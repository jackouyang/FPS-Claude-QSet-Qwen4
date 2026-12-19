import * as THREE from 'three';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';

/* =====================================================================
   BLACK HORIZON - enemies.js
   Robots, AI, projectiles, dismemberment.  Three.js r170, ES modules.
   ===================================================================== */

/* ---------------- scratch (no per-frame allocation) ---------------- */
const _m4 = new THREE.Matrix4();
const _q = new THREE.Quaternion();
const _q2 = new THREE.Quaternion();
const _eu = new THREE.Euler();
const _pv = new THREE.Vector3();
const _ps = new THREE.Vector3(1, 1, 1);
const UP = new THREE.Vector3(0, 1, 0);
const DOWN = new THREE.Vector3(0, -1, 0);
const ZAX = new THREE.Vector3(0, 0, 1);
const sA = new THREE.Vector3(), sB = new THREE.Vector3(), sC = new THREE.Vector3(), sD = new THREE.Vector3();
const sE = new THREE.Vector3(), sF = new THREE.Vector3(), sG = new THREE.Vector3(), sH = new THREE.Vector3();
const _sh = new THREE.Vector3();
const GRAV = 9.81, TAU = Math.PI * 2;
const MAX_DEBRIS = 70, MAX_PROJ = 60;

/* ---------------- geometry helpers ---------------- */
function xf(g, x, y, z, rx, ry, rz, s) {
  _eu.set(rx || 0, ry || 0, rz || 0);
  _q.setFromEuler(_eu);
  _pv.set(x || 0, y || 0, z || 0);
  const sc = s === undefined ? 1 : s;
  _ps.set(sc, sc, sc);
  _m4.compose(_pv, _q, _ps);
  g.applyMatrix4(_m4);
  return g;
}
function ni(g) { if (g.index) { const o = g.toNonIndexed(); g.dispose(); return o; } return g; }
function cyl(rt, rb, h, seg, open) { return new THREE.CylinderGeometry(rt, rb, h, seg || 12, 1, !!open); }
function lathe(pts, seg) {
  const v = [];
  for (let i = 0; i < pts.length; i++) v.push(new THREE.Vector2(Math.max(0.0005, pts[i][0]), pts[i][1]));
  return new THREE.LatheGeometry(v, seg || 16);
}
/* chamfered box: exact w x h x d, bevelled edges */
function chamferBox(w, h, d, c) {
  c = Math.min(c === undefined ? 0.012 : c, w * 0.24, h * 0.24, d * 0.4);
  const a = w / 2 - c, b = h / 2 - c, k = Math.min(c, a * 0.8, b * 0.8);
  const s = new THREE.Shape();
  s.moveTo(-a + k, -b); s.lineTo(a - k, -b); s.lineTo(a, -b + k); s.lineTo(a, b - k);
  s.lineTo(a - k, b); s.lineTo(-a + k, b); s.lineTo(-a, b - k); s.lineTo(-a, -b + k);
  s.closePath();
  const dep = Math.max(0.002, d - 2 * c);
  const g = new THREE.ExtrudeGeometry(s, {
    depth: dep, bevelEnabled: true, bevelSize: c, bevelThickness: c,
    bevelSegments: 1, steps: 1, curveSegments: 1
  });
  g.translate(0, 0, -dep / 2);
  g.computeVertexNormals();
  return g;
}
/* merge [mat,geo,mat,geo,...] into one Group, one mesh per material */
function part(name, x, y, z, list) {
  const g = new THREE.Group(); g.name = name; g.position.set(x, y, z);
  const map = new Map();
  for (let i = 0; i < list.length; i += 2) {
    const m = list[i]; let a = map.get(m);
    if (!a) { a = []; map.set(m, a); }
    a.push(list[i + 1]);
  }
  map.forEach((geos, m) => {
    const geo = geos.length === 1 ? geos[0] : mergeGeometries(geos, false);
    if (!geo) return;
    const mesh = new THREE.Mesh(geo, m);
    mesh.castShadow = true; mesh.receiveShadow = true;
    g.add(mesh);
  });
  return g;
}

/* ---------------- procedural surface texture ---------------- */
function makeTextures() {
  const S = 256;
  const mk = () => { const c = document.createElement('canvas'); c.width = c.height = S; return c; };
  const cc = mk(), cr = mk(), cb = mk();
  const gc = cc.getContext('2d'), gr = cr.getContext('2d'), gb = cb.getContext('2d');
  gc.fillStyle = '#9ba096'; gc.fillRect(0, 0, S, S);
  gr.fillStyle = '#8a8a8a'; gr.fillRect(0, 0, S, S);
  gb.fillStyle = '#808080'; gb.fillRect(0, 0, S, S);
  // grime blotches
  for (let i = 0; i < 190; i++) {
    const x = Math.random() * S, y = Math.random() * S, r = 5 + Math.random() * 36, a = 0.04 + Math.random() * 0.13;
    let g1 = gc.createRadialGradient(x, y, 0, x, y, r);
    g1.addColorStop(0, 'rgba(38,36,30,' + a + ')'); g1.addColorStop(1, 'rgba(38,36,30,0)');
    gc.fillStyle = g1; gc.beginPath(); gc.arc(x, y, r, 0, TAU); gc.fill();
    let g2 = gr.createRadialGradient(x, y, 0, x, y, r);
    g2.addColorStop(0, 'rgba(255,255,255,' + (a * 1.5) + ')'); g2.addColorStop(1, 'rgba(255,255,255,0)');
    gr.fillStyle = g2; gr.beginPath(); gr.arc(x, y, r, 0, TAU); gr.fill();
    let g3 = gb.createRadialGradient(x, y, 0, x, y, r);
    g3.addColorStop(0, 'rgba(90,90,90,' + (a * 0.8) + ')'); g3.addColorStop(1, 'rgba(128,128,128,0)');
    gb.fillStyle = g3; gb.beginPath(); gb.arc(x, y, r, 0, TAU); gb.fill();
  }
  // panel lines
  gc.lineWidth = 2; gr.lineWidth = 2; gb.lineWidth = 2;
  for (let i = 0; i < 9; i++) {
    const h = Math.random() < 0.5, p = Math.floor(Math.random() * S);
    gc.strokeStyle = 'rgba(28,30,28,0.55)'; gr.strokeStyle = 'rgba(60,60,60,0.5)'; gb.strokeStyle = 'rgba(40,40,40,0.9)';
    gc.beginPath(); gr.beginPath(); gb.beginPath();
    if (h) { gc.moveTo(0, p); gc.lineTo(S, p); gr.moveTo(0, p); gr.lineTo(S, p); gb.moveTo(0, p); gb.lineTo(S, p); }
    else { gc.moveTo(p, 0); gc.lineTo(p, S); gr.moveTo(p, 0); gr.lineTo(p, S); gb.moveTo(p, 0); gb.lineTo(p, S); }
    gc.stroke(); gr.stroke(); gb.stroke();
  }
  for (let i = 0; i < 5; i++) {
    const x = Math.random() * S, y = Math.random() * S, w = 20 + Math.random() * 70, h = 20 + Math.random() * 70;
    gc.strokeStyle = 'rgba(30,32,30,0.5)'; gc.strokeRect(x, y, w, h);
    gb.strokeStyle = 'rgba(45,45,45,0.85)'; gb.strokeRect(x, y, w, h);
    gr.strokeStyle = 'rgba(70,70,70,0.5)'; gr.strokeRect(x, y, w, h);
  }
  // scratches (bright on colour, low roughness, grooves on bump)
  for (let i = 0; i < 220; i++) {
    const x = Math.random() * S, y = Math.random() * S, l = 4 + Math.random() * 40;
    const a = Math.random() * TAU, dx = Math.cos(a) * l, dy = Math.sin(a) * l;
    gc.strokeStyle = 'rgba(215,218,210,' + (0.10 + Math.random() * 0.25) + ')';
    gc.lineWidth = Math.random() < 0.8 ? 1 : 2;
    gc.beginPath(); gc.moveTo(x, y); gc.lineTo(x + dx, y + dy); gc.stroke();
    gr.strokeStyle = 'rgba(40,40,40,0.5)'; gr.lineWidth = 1;
    gr.beginPath(); gr.moveTo(x, y); gr.lineTo(x + dx, y + dy); gr.stroke();
    gb.strokeStyle = 'rgba(190,190,190,0.5)'; gb.lineWidth = 1;
    gb.beginPath(); gb.moveTo(x, y); gb.lineTo(x + dx, y + dy); gb.stroke();
  }
  // rivets
  for (let i = 0; i < 90; i++) {
    const x = Math.random() * S, y = Math.random() * S;
    gc.fillStyle = 'rgba(60,62,58,0.5)'; gc.beginPath(); gc.arc(x, y, 1.8, 0, TAU); gc.fill();
    gb.fillStyle = 'rgba(210,210,210,0.7)'; gb.beginPath(); gb.arc(x, y, 1.8, 0, TAU); gb.fill();
  }
  const t1 = new THREE.CanvasTexture(cc), t2 = new THREE.CanvasTexture(cr), t3 = new THREE.CanvasTexture(cb);
  for (const t of [t1, t2, t3]) { t.wrapS = t.wrapT = THREE.RepeatWrapping; t.repeat.set(2, 2); }
  t1.colorSpace = THREE.SRGBColorSpace;
  t1.anisotropy = t2.anisotropy = t3.anisotropy = 4;
  return { col: t1, rgh: t2, bmp: t3 };
}

function makeMaterials(T) {
  const base = { map: T.col, roughnessMap: T.rgh, bumpMap: T.bmp, bumpScale: 0.02, metalness: 0.85, roughness: 0.55 };
  const M = {
    hull: new THREE.MeshStandardMaterial(Object.assign({}, base, { color: 0x5d6455 })),
    hull2: new THREE.MeshStandardMaterial(Object.assign({}, base, { color: 0x3d4249, metalness: 0.92, roughness: 0.42 })),
    dark: new THREE.MeshStandardMaterial({ color: 0x1a1c1f, metalness: 0.45, roughness: 0.78 }),
    amber: new THREE.MeshStandardMaterial(Object.assign({}, base, { color: 0xb8791f, metalness: 0.6, roughness: 0.5 })),
    rubber: new THREE.MeshStandardMaterial({ color: 0x141518, metalness: 0.1, roughness: 0.95 }),
    lensP: new THREE.MeshStandardMaterial({ color: 0x101010, emissive: 0xfff0cf, emissiveIntensity: 2.2, metalness: 0.3, roughness: 0.25 }),
    lensA: new THREE.MeshStandardMaterial({ color: 0x101010, emissive: 0xffa62a, emissiveIntensity: 2.8, metalness: 0.3, roughness: 0.25 }),
    lensR: new THREE.MeshStandardMaterial({ color: 0x101010, emissive: 0xff3a10, emissiveIntensity: 4.0, metalness: 0.3, roughness: 0.25 }),
    core: new THREE.MeshStandardMaterial({ color: 0x120a04, emissive: 0xff8a1e, emissiveIntensity: 3.0, metalness: 0.2, roughness: 0.4 }),
    flash: new THREE.MeshStandardMaterial({ color: 0xffffff, emissive: 0xff5a20, emissiveIntensity: 1.6, metalness: 0.2, roughness: 0.5 }),
    disc: new THREE.MeshBasicMaterial({ color: 0x9fb0c0, transparent: true, opacity: 0.12, depthWrite: false, side: THREE.DoubleSide })
  };
  return M;
}

/* ---------------- drone "Wasp" ---------------- */
function buildDrone(M) {
  const root = new THREE.Group(); root.name = 'drone';
  const H = M.hull, G = M.hull2, K = M.dark, A = M.amber;
  const b = [];
  b.push(H, xf(ni(cyl(0.45, 0.42, 0.13, 6)), 0, 0, 0, 0, Math.PI / 6, 0));
  b.push(H, xf(ni(cyl(0.30, 0.44, 0.08, 6)), 0, 0.10, 0, 0, Math.PI / 6, 0));
  b.push(G, xf(ni(cyl(0.36, 0.30, 0.07, 6)), 0, -0.09, 0, 0, Math.PI / 6, 0));
  b.push(G, xf(chamferBox(0.30, 0.06, 0.26, 0.012), 0, 0.155, 0.02));
  b.push(K, xf(chamferBox(0.20, 0.03, 0.16, 0.008), 0, 0.19, 0.02));
  // recessed sensor eye
  b.push(G, xf(ni(cyl(0.10, 0.13, 0.14, 16)), 0, 0.02, 0.28, Math.PI / 2, 0, 0));
  b.push(K, xf(ni(cyl(0.135, 0.135, 0.035, 16)), 0, 0.02, 0.35, Math.PI / 2, 0, 0));
  b.push(H, xf(chamferBox(0.28, 0.035, 0.12, 0.008), 0, 0.115, 0.32));
  b.push(K, xf(chamferBox(0.05, 0.05, 0.06, 0.01), 0, -0.075, 0.33));
  // underslung twin emitter
  b.push(G, xf(chamferBox(0.20, 0.09, 0.24, 0.015), 0, -0.135, 0.08));
  for (let s = -1; s <= 1; s += 2) {
    b.push(K, xf(ni(cyl(0.038, 0.038, 0.08, 10)), s * 0.055, -0.15, 0.19, Math.PI / 2, 0, 0));
    b.push(G, xf(ni(cyl(0.020, 0.026, 0.28, 10)), s * 0.055, -0.15, 0.34, Math.PI / 2, 0, 0));
    b.push(K, xf(ni(cyl(0.030, 0.020, 0.05, 10)), s * 0.055, -0.15, 0.48, Math.PI / 2, 0, 0));
  }
  // antennae
  for (let s = -1; s <= 1; s += 2) {
    b.push(K, xf(ni(cyl(0.024, 0.030, 0.06, 8)), s * 0.17, 0.09, -0.22));
    b.push(G, xf(ni(cyl(0.005, 0.002, 0.36, 6)), s * 0.21, 0.26, -0.30, 0.4, 0, s * 0.22));
    b.push(A, xf(ni(new THREE.SphereGeometry(0.013, 6, 5)), s * 0.245, 0.43, -0.37));
  }
  // ducts / struts
  const DP = [[0.34, 0.28], [-0.34, 0.28], [0.34, -0.28], [-0.34, -0.28]];
  for (let i = 0; i < 4; i++) {
    const dx = DP[i][0], dz = DP[i][1];
    b.push(G, xf(ni(lathe([[0.085, 0], [0.115, 0.006], [0.128, 0.03], [0.118, 0.058], [0.088, 0.064], [0.085, 0]])), dx, 0, dz));
    b.push(K, xf(ni(cyl(0.05, 0.062, 0.05, 10)), dx, -0.02, dz));
    b.push(H, xf(chamferBox(0.055, 0.04, 0.24, 0.01), dx * 0.55, 0.02, dz * 0.55, 0, Math.atan2(dx, dz), 0));
    b.push(G, xf(chamferBox(0.03, 0.09, 0.05, 0.008), dx * 0.86, 0.05, dz * 0.86));
  }
  // landing skids
  for (let s = -1; s <= 1; s += 2) {
    b.push(G, xf(chamferBox(0.04, 0.035, 0.50, 0.01), s * 0.24, -0.32, 0));
    b.push(K, xf(ni(cyl(0.012, 0.012, 0.06, 6)), s * 0.24, -0.345, 0.22));
    for (let t = -1; t <= 1; t += 2) b.push(K, xf(ni(cyl(0.014, 0.017, 0.20, 8)), s * 0.24, -0.22, t * 0.17, t * 0.16, 0, 0));
  }
  // warning stripes, vents, bolts
  for (let i = 0; i < 4; i++) {
    const a = i * Math.PI / 2 + Math.PI / 4;
    b.push(A, xf(chamferBox(0.11, 0.012, 0.05, 0.004), Math.sin(a) * 0.28, 0.145, Math.cos(a) * 0.28, 0, a, 0));
  }
  for (let i = 0; i < 3; i++) b.push(K, xf(chamferBox(0.16, 0.012, 0.02, 0.004), 0, 0.185, -0.06 + i * 0.05));
  for (let i = 0; i < 8; i++) {
    const a = i * Math.PI / 4;
    b.push(K, xf(ni(cyl(0.012, 0.012, 0.02, 6)), Math.sin(a) * 0.36, 0.075, Math.cos(a) * 0.36));
  }
  root.add(part('body', 0, 0, 0, b));

  const discGeo = new THREE.CircleGeometry(0.105, 18); discGeo.rotateX(-Math.PI / 2);
  const names = ['body'];
  for (let i = 0; i < 4; i++) {
    const l = [G, xf(ni(cyl(0.032, 0.040, 0.06, 10)), 0, 0, 0), K, xf(ni(cyl(0.014, 0.014, 0.10, 8)), 0, 0.02, 0)];
    for (let k = 0; k < 3; k++) {
      const a = k * 2.0944 + i * 0.5;
      l.push(H, xf(chamferBox(0.020, 0.007, 0.105, 0.003), Math.sin(a) * 0.062, 0.006, Math.cos(a) * 0.062, 0.14, a, 0));
    }
    const r = part('rotor' + i, DP[i][0], 0.045, DP[i][1], l);
    const disc = new THREE.Mesh(discGeo, M.disc); disc.position.y = 0.035; r.add(disc);
    root.add(r); names.push('rotor' + i);
  }
  root.add(part('lens', 0, 0.02, 0.375, [M.lensP, xf(ni(cyl(0.055, 0.062, 0.035, 14)), 0, 0, 0, Math.PI / 2, 0, 0)]));
  names.push('lens');
  root.partNames = names;
  return root;
}

/* ---------------- strider / brute ---------------- */
function buildStrider(M, brute) {
  const root = new THREE.Group(); root.name = brute ? 'brute' : 'strider';
  const H = M.hull, G = M.hull2, K = M.dark, A = M.amber, R = M.rubber;
  const names = [];
  /* --- torso --- */
  const b = [];
  b.push(H, xf(chamferBox(0.62, 0.42, 0.80, 0.05), 0, 0, 0));
  b.push(H, xf(chamferBox(0.50, 0.10, 0.60, 0.03), 0, 0.25, -0.02));
  b.push(G, xf(chamferBox(0.56, 0.28, 0.18, 0.04), 0, -0.02, 0.42, -0.28, 0, 0));
  for (let s = -1; s <= 1; s += 2) {
    b.push(G, xf(chamferBox(0.10, 0.30, 0.64, 0.03), s * 0.36, -0.02, 0));
    b.push(K, xf(ni(cyl(0.09, 0.09, 0.13, 12)), s * 0.34, -0.06, 0.30, 0, 0, Math.PI / 2));
    b.push(K, xf(ni(cyl(0.09, 0.09, 0.13, 12)), s * 0.34, -0.06, -0.30, 0, 0, Math.PI / 2));
  }
  // exposed power core (weak spot) at the back
  b.push(G, xf(ni(cyl(0.20, 0.22, 0.16, 16)), 0, 0.02, -0.44, Math.PI / 2, 0, 0));
  b.push(K, xf(ni(lathe([[0.13, 0], [0.19, 0.012], [0.20, 0.05], [0.16, 0.072], [0.13, 0.062]])), 0, 0.02, -0.52, Math.PI / 2, 0, 0));
  b.push(M.core, xf(ni(cyl(0.115, 0.115, 0.05, 16)), 0, 0.02, -0.55, Math.PI / 2, 0, 0));
  for (let i = 0; i < 4; i++) {
    const a = i * 1.5708 + 0.7854;
    b.push(K, xf(chamferBox(0.03, 0.03, 0.10, 0.006), Math.sin(a) * 0.16, 0.02 + Math.cos(a) * 0.16, -0.50));
  }
  b.push(G, xf(ni(cyl(0.10, 0.13, 0.18, 12)), 0, 0.30, 0.04));
  // emitters
  const ex = brute ? [-0.24, 0.24] : [0];
  for (let i = 0; i < ex.length; i++) {
    const x = ex[i];
    b.push(G, xf(chamferBox(0.20, 0.20, 0.26, 0.03), x, -0.04, 0.44));
    b.push(K, xf(ni(cyl(0.09, 0.09, 0.18, 12)), x, -0.04, 0.62, Math.PI / 2, 0, 0));
    b.push(G, xf(ni(cyl(0.055, 0.070, 0.62, 12)), x, -0.04, 0.95, Math.PI / 2, 0, 0));
    b.push(R, xf(ni(cyl(0.062, 0.062, 0.05, 12)), x, -0.04, 1.10, Math.PI / 2, 0, 0));
    b.push(K, xf(ni(cyl(0.075, 0.058, 0.09, 12)), x, -0.04, 1.28, Math.PI / 2, 0, 0));
  }
  // power pack, vents, cables, bolts, markings
  b.push(G, xf(chamferBox(0.34, 0.16, 0.30, 0.03), 0, 0.32, -0.18));
  b.push(K, xf(chamferBox(0.30, 0.03, 0.26, 0.01), 0, 0.41, -0.18));
  for (let i = 0; i < 4; i++) b.push(K, xf(chamferBox(0.26, 0.015, 0.03, 0.005), 0, 0.30, 0.06 + i * 0.06));
  for (let s = -1; s <= 1; s += 2) b.push(R, xf(ni(cyl(0.022, 0.022, 0.50, 8)), s * 0.22, 0.16, -0.10, 1.2, 0, s * 0.2));
  for (let i = 0; i < 8; i++) {
    const a = i * 0.7854;
    b.push(K, xf(ni(cyl(0.014, 0.014, 0.025, 6)), Math.sin(a) * 0.26, 0.20, Math.cos(a) * 0.30));
  }
  for (let i = 0; i < 3; i++) b.push(A, xf(chamferBox(0.14, 0.012, 0.06, 0.004), -0.18 + i * 0.18, 0.26, 0.22));
  if (brute) {
    for (let s = -1; s <= 1; s += 2) {
      b.push(H, xf(chamferBox(0.10, 0.34, 0.50, 0.03), s * 0.44, 0.02, 0.02));
      b.push(A, xf(chamferBox(0.06, 0.06, 0.30, 0.015), s * 0.50, 0.16, 0.02));
    }
    b.push(H, xf(chamferBox(0.44, 0.10, 0.30, 0.03), 0, 0.30, 0.28));
  }
  root.add(part('body', 0, 1.02, 0, b)); names.push('body');

  /* --- sensor head --- */
  const h = [];
  h.push(H, xf(chamferBox(0.30, 0.18, 0.34, 0.03), 0, 0, 0));
  h.push(G, xf(chamferBox(0.24, 0.07, 0.05, 0.012), 0, 0.01, 0.18));
  h.push(K, xf(ni(cyl(0.05, 0.05, 0.06, 12)), 0.08, 0.01, 0.17, Math.PI / 2, 0, 0));
  h.push(K, xf(ni(cyl(0.032, 0.032, 0.05, 10)), -0.09, 0.03, 0.16, Math.PI / 2, 0, 0));
  h.push(G, xf(chamferBox(0.20, 0.04, 0.20, 0.012), 0, 0.10, -0.02));
  h.push(K, xf(ni(cyl(0.006, 0.003, 0.30, 6)), 0.11, 0.22, -0.10, 0.25, 0, 0.15));
  h.push(A, xf(ni(new THREE.SphereGeometry(0.014, 6, 5)), 0.13, 0.36, -0.14));
  for (let s = -1; s <= 1; s += 2) h.push(G, xf(chamferBox(0.03, 0.10, 0.16, 0.01), s * 0.16, 0.02, -0.04));
  const head = part('head', 0, 1.40, 0.04, h); root.add(head); names.push('head');
  const lens = part('lens', 0.08, 0.01, 0.20, [M.lensP, xf(ni(cyl(0.042, 0.048, 0.03, 12)), 0, 0, 0, Math.PI / 2, 0, 0)]);
  head.add(lens); names.push('lens');

  /* --- legs --- */
  const hips = [[0.36, -0.06, 0.30], [-0.36, -0.06, 0.30], [0.36, -0.06, -0.30], [-0.36, -0.06, -0.30]];
  for (let i = 0; i < 4; i++) {
    const u = [];
    u.push(G, xf(ni(cyl(0.075, 0.075, 0.14, 12)), 0, 0, 0, 0, 0, Math.PI / 2));
    u.push(H, xf(chamferBox(0.10, 0.50, 0.13, 0.02), 0, -0.27, 0.01));
    u.push(K, xf(ni(cyl(0.028, 0.028, 0.34, 8)), 0.055, -0.24, -0.05, 0.12, 0, 0));
    u.push(G, xf(chamferBox(0.06, 0.16, 0.06, 0.015), -0.05, -0.16, 0.04));
    const up = part('leg' + i, hips[i][0], 1.02 + hips[i][1], hips[i][2], u);
    root.add(up); names.push('leg' + i);
    const l = [];
    l.push(K, xf(ni(cyl(0.06, 0.06, 0.12, 12)), 0, 0, 0, 0, 0, Math.PI / 2));
    l.push(H, xf(chamferBox(0.075, 0.52, 0.09, 0.018), 0, -0.28, 0));
    l.push(K, xf(ni(cyl(0.022, 0.022, 0.30, 8)), -0.045, -0.26, 0.03, 0.1, 0, 0));
    l.push(G, xf(chamferBox(0.13, 0.05, 0.18, 0.015), 0, -0.545, 0.02));
    l.push(R, xf(chamferBox(0.11, 0.03, 0.15, 0.01), 0, -0.575, 0.02));
    const kn = part('leg' + i + 'k', 0, -0.52, 0, l);
    up.add(kn); names.push('leg' + i + 'k');
  }
  if (brute) root.scale.setScalar(1.45);
  root.partNames = names;
  return root;
}

/* ---------------- enemy stats ---------------- */
const DEF = {
  drone: { hp: 45, speed: 5.2, radius: 0.45, height: 0.9, eye: 0.10, view: 55, range: 24, dmg: 7, sY: 0.0, sR: 0.48, cool: 1.5 },
  strider: { hp: 130, speed: 2.6, radius: 0.55, height: 1.7, eye: 1.45, view: 50, range: 28, dmg: 12, sY: 1.05, sR: 0.60, cool: 1.9 },
  brute: { hp: 420, speed: 1.9, radius: 0.80, height: 2.4, eye: 2.00, view: 50, range: 32, dmg: 14, sY: 1.55, sR: 0.85, cool: 2.6 }
};

function sphereHit(o, d, c, r, maxT) {
  _sh.subVectors(c, o);
  const tca = _sh.dot(d);
  const d2 = _sh.lengthSq() - tca * tca;
  const r2 = r * r;
  if (d2 > r2) return -1;
  const th = Math.sqrt(r2 - d2);
  let t = tca - th; if (t < 0) t = tca + th;
  if (t < 0 || t > maxT) return -1;
  return t;
}

/* ===================================================================== */
export class Enemies {
  constructor(o) {
    this.scene = o.scene; this.world = o.world; this.flow = o.flow;
    this.fx = o.fx; this.audio = o.audio; this.mats = o.mats || null;
    this.onKill = o.onKill || function () { };
    this.onPlayerHit = o.onPlayerHit || function () { };
    this.list = [];
    this.diff = { speed: 1, cool: 1, dmg: 1, evade: 1, evadeT: 1 }; // difficulty multipliers, set by main.js
    this.debris = [];
    this.tex = makeTextures();
    this.M = makeMaterials(this.tex);
    this.tpl = {
      drone: buildDrone(this.M),
      strider: buildStrider(this.M, false),
      brute: buildStrider(this.M, true)
    };
    this._zero = new THREE.Matrix4().makeScale(0, 0, 0);
    this._initProj();
  }

  /* ---------------- projectiles ---------------- */
  _initProj() {
    const g = new THREE.CapsuleGeometry(0.05, 0.55, 3, 8);
    g.rotateX(Math.PI / 2);
    const m = new THREE.MeshBasicMaterial({
      color: 0xff8a3a, transparent: true, opacity: 0.95,
      blending: THREE.AdditiveBlending, depthWrite: false
    });
    this.pMesh = new THREE.InstancedMesh(g, m, MAX_PROJ);
    this.pMesh.frustumCulled = false;
    this.pMesh.count = MAX_PROJ;
    this.pMesh.instanceMatrix.setUsage(THREE.DynamicDrawUsage);
    this.scene.add(this.pMesh);
    this.proj = [];
    for (let i = 0; i < MAX_PROJ; i++) {
      this.proj.push({ on: false, p: new THREE.Vector3(), v: new THREE.Vector3(), life: 0, dmg: 0 });
      this.pMesh.setMatrixAt(i, this._zero);
    }
    this.pMesh.instanceMatrix.needsUpdate = true;
  }

  _spawnProj(pos, dir, dmg) {
    for (let i = 0; i < MAX_PROJ; i++) {
      const p = this.proj[i];
      if (p.on) continue;
      p.on = true; p.life = 2.6; p.dmg = dmg;
      p.p.copy(pos); p.v.copy(dir).multiplyScalar(26);
      return;
    }
  }

  _updateProj(dt, player) {
    const mesh = this.pMesh;
    let dirty = false;
    for (let i = 0; i < MAX_PROJ; i++) {
      const p = this.proj[i];
      if (!p.on) continue;
      dirty = true;
      p.life -= dt;
      sA.copy(p.v).multiplyScalar(dt);
      const len = sA.length();
      if (len < 1e-6 || p.life <= 0) { p.on = false; mesh.setMatrixAt(i, this._zero); continue; }
      sB.copy(sA).multiplyScalar(1 / len);
      let hit = false;
      const h = this.world.ray(p.p, sB, len + 0.06);
      if (h) {
        sC.copy(p.p).addScaledVector(sB, h.t);
        sD.set(h.nx || 0, h.ny || 1, h.nz || 0);
        this.fx.sparks(sC, sD, 5, 0.8);
        hit = true;
      }
      if (!hit && player && !player.dead) {
        for (let k = 0; k < 2; k++) {
          sE.set(player.pos.x, player.pos.y - k * 0.55, player.pos.z);
          sF.subVectors(sE, p.p);
          let t = sF.dot(sB); if (t < 0) t = 0; else if (t > len) t = len;
          sG.copy(sB).multiplyScalar(t).add(p.p);
          if (sG.distanceToSquared(sE) < 0.2025) { // 0.45 m sphere
            hit = true;
            this.onPlayerHit(p.dmg, sG);
            break;
          }
        }
      }
      if (hit) { p.on = false; mesh.setMatrixAt(i, this._zero); continue; }
      p.p.add(sA);
      _q.setFromUnitVectors(ZAX, sB);
      _m4.compose(p.p, _q, _ps.set(1, 1, 1));
      mesh.setMatrixAt(i, _m4);
    }
    if (dirty) mesh.instanceMatrix.needsUpdate = true;
  }

  /* ---------------- spawning ---------------- */
  spawn(type, x, z) {
    const tpl = this.tpl[type];
    if (!tpl) return null;
    const d = DEF[type];
    const g = tpl.clone(true);
    g.position.set(x, 0, z);
    const e = {
      type: type, group: g, partNames: tpl.partNames, parts: {},
      meshes: [], lensMeshes: [], flashMeshes: [],
      hp: d.hp, maxhp: d.hp, dead: false, remove: false,
      pos: new THREE.Vector3(x, type === 'drone' ? 3.0 : 0, z),
      vel: new THREE.Vector3(), prev: new THREE.Vector3(x, 0, z),
      yaw: Math.random() * TAU, tYaw: 0, faceT: 0,
      speed: d.speed, radius: d.radius, height: d.height, eyeY: d.eye,
      view: d.view, range: d.range, dmg: d.dmg, cool: d.cool,
      sphereY: d.sY, sphereR: d.sR,
      weakLocal: new THREE.Vector3(0, 1.04, -0.58), weakWorld: new THREE.Vector3(), weakR: 0,
      mzA: new THREE.Vector3(), mzB: new THREE.Vector3(), mzIdx: 0,
      state: 'patrol', timer: 0, losT: Math.random() * 0.15, sees: false,
      lastSeen: -99, lkx: x, lkz: z, searchT: 0,
      fireT: 0.6 + Math.random(), tele: 0, burst: 0,
      flashT: 0, _flashing: false, _lens: null,
      arcT: 0, smokeT: 0, hurtT: 0, flinch: 0,
      tx: x, tz: z, retarget: 0, evadeT: 0, evadeDir: 1,
      orbit: Math.random() * TAU, orbitDir: Math.random() < 0.5 ? 1 : -1,
      prefRange: 9 + Math.random() * 5, hoverY: 3, bob: Math.random() * TAU,
      gait: Math.random(), dieT: 0, spin: new THREE.Vector3(), legs: [], expScale: 0.5
    };
    g.traverse(function (o) { if (o.isMesh) e.meshes.push({ mesh: o, mat: o.material }); });
    for (let i = 0; i < tpl.partNames.length; i++) {
      const n = tpl.partNames[i];
      e.parts[n] = g.getObjectByName(n);
    }
    const lg = e.parts.lens;
    if (lg) lg.traverse(function (o) { if (o.isMesh) e.lensMeshes.push(o); });
    const set = new Set(e.lensMeshes);
    e.flashMeshes = e.meshes.filter(function (r) { return !set.has(r.mesh); });

    if (type === 'drone') {
      e.mzA.set(0, -0.15, 0.50);
      e.hoverY = 3.0;
    } else {
      e.mzA.set(0, 0.98, 1.35);
      if (type === 'brute') { e.mzA.set(-0.24, 0.98, 1.35); e.mzB.set(0.24, 0.98, 1.35); }
      e.weakR = type === 'brute' ? 0.42 : 0.30;
      const hips = [[0.36, 0.30], [-0.36, 0.30], [0.36, -0.30], [-0.36, -0.30]];
      for (let i = 0; i < 4; i++) {
        const sx = hips[i][0] > 0 ? 1 : -1, sz = hips[i][1] > 0 ? 1 : -1;
        e.legs.push({
          hip: new THREE.Vector3(hips[i][0], 0.96, hips[i][1]),
          off: new THREE.Vector3(sx * 0.30, 0, sz * 0.26),
          bend: new THREE.Vector3(sx * 0.8, 0.35, sz * 0.8).normalize(),
          foot: new THREE.Vector3(x + hips[i][0], 0.02, z + hips[i][1]),
          from: new THREE.Vector3(), to: new THREE.Vector3(),
          t: 1, planted: true, phase: (i === 0 || i === 3) ? 0 : 1,
          obj: e.parts['leg' + i], knee: e.parts['leg' + i + 'k']
        });
      }
    }
    this.scene.add(g);
    this.list.push(e);
    return e;
  }

  get alive() { let n = 0; for (let i = 0; i < this.list.length; i++) if (!this.list[i].dead) n++; return n; }

  clear() {
    for (let i = 0; i < this.list.length; i++) this.scene.remove(this.list[i].group);
    this.list.length = 0;
    for (let i = 0; i < this.debris.length; i++) this.scene.remove(this.debris[i].obj);
    this.debris.length = 0;
    for (let i = 0; i < MAX_PROJ; i++) { this.proj[i].on = false; this.pMesh.setMatrixAt(i, this._zero); }
    this.pMesh.instanceMatrix.needsUpdate = true;
  }

  dispose() {
    this.clear();
    const kill = function (root) {
      root.traverse(function (o) { if (o.geometry) o.geometry.dispose(); });
    };
    kill(this.tpl.drone); kill(this.tpl.strider); kill(this.tpl.brute);
    this.pMesh.geometry.dispose(); this.pMesh.material.dispose();
    this.scene.remove(this.pMesh);
    for (const k in this.M) { if (this.M[k] && this.M[k].dispose) this.M[k].dispose(); }
    this.tex.col.dispose(); this.tex.rgh.dispose(); this.tex.bmp.dispose();
  }

  /* ---------------- queries ---------------- */
  ray(o, d, max) {
    let best = null, bt = max;
    for (let i = 0; i < this.list.length; i++) {
      const e = this.list[i];
      if (e.dead) continue;
      sA.copy(e.pos); sA.y += e.sphereY;
      let t = sphereHit(o, d, sA, e.sphereR, bt);
      if (t >= 0) {
        bt = t;
        best = { t: t, enemy: e, point: new THREE.Vector3().copy(o).addScaledVector(d, t), weak: false };
      }
      if (e.weakR > 0) {
        t = sphereHit(o, d, e.weakWorld, e.weakR, bt);
        if (t >= 0) {
          bt = t;
          best = { t: t, enemy: e, point: new THREE.Vector3().copy(o).addScaledVector(d, t), weak: true };
        }
      }
    }
    return best;
  }

  noise(pos, radius) {
    for (let i = 0; i < this.list.length; i++) {
      const e = this.list[i];
      if (e.dead) continue;
      const dx = e.pos.x - pos.x, dz = e.pos.z - pos.z;
      if (dx * dx + dz * dz > radius * radius) continue;
      e.lkx = pos.x; e.lkz = pos.z;
      if (e.state === 'patrol') {
        e.state = 'suspicious'; e.timer = 1.2;
        e.tYaw = Math.atan2(pos.x - e.pos.x, pos.z - e.pos.z);
      } else if (e.state === 'search' || e.state === 'chase') {
        e.searchT = 5;
      }
    }
  }

  blast(pos, radius, amount) {
    for (let i = this.list.length - 1; i >= 0; i--) {
      const e = this.list[i];
      if (e.dead) continue;
      sA.set(e.pos.x - pos.x, (e.pos.y + e.sphereY) - pos.y, e.pos.z - pos.z);
      const d = sA.length(), lim = radius + e.sphereR;
      if (d > lim) continue;
      const f = 1 - Math.max(0, Math.min(1, d / lim));
      if (d > 1e-4) sA.multiplyScalar(1 / d); else sA.set(0, 1, 0);
      this.damage(e, amount * f, null, sA);
      if (!e.dead) e.vel.addScaledVector(sA, 2.2 * f);
    }
  }

  damage(e, amount, point, dir) {
    if (!e || e.dead) return;
    let mult = 1;
    if (e.weakR > 0 && point && point.distanceToSquared(e.weakWorld) < e.weakR * e.weakR * 4) mult = 2.5;
    e.hp -= amount * mult;
    e.flashT = 0.09;
    e.flinch = 0.35;
    if (point) {
      sB.set(0, 1, 0);
      if (dir) sB.copy(dir).multiplyScalar(-1);
      this.fx.sparks(point, sB, 8, 1.2);
    }
    if (e.hp <= 0) { this._kill(e); return; }
    if (e.type === 'drone' && Math.random() < this.diff.evade) { e.state = 'evade'; e.evadeT = 0.7 * this.diff.evadeT; e.evadeDir = Math.random() < 0.5 ? 1 : -1; }
    else if (e.state === 'patrol' || e.state === 'search' || e.state === 'suspicious') {
      e.state = 'chase'; e.searchT = 5;
      if (this.audio) this.audio.alert(e.pos);
    }
  }

  _kill(e) {
    if (e.dead) return;
    e.dead = true;
    if (e.type === 'drone') {
      e.dieT = 0.22 + Math.random() * 0.2;
      e.spin.set((Math.random() - 0.5) * 10, (Math.random() - 0.5) * 8, (Math.random() - 0.5) * 10);
      e.vel.y = 1.2; e.smokeT = 0;
    } else {
      this._explode(e);
      e.remove = true;
    }
  }

  _explode(e) {
    if (e.exploded) return; e.exploded = true; // score and blast once per machine
    const s = e.type === 'drone' ? 0.85 : (e.type === 'strider' ? 1.05 : 1.5);
    this.fx.explosion(e.pos, s, 1);
    this._detach(e);
    this.onKill(e.type, e.pos);
  }

  _detach(e) {
    const g = e.group;
    g.updateMatrixWorld(true);
    for (let i = 0; i < e.partNames.length; i++) {
      const o = e.parts[e.partNames[i]];
      if (!o) continue;
      this.scene.attach(o);
      sA.subVectors(o.position, e.pos);
      const d = sA.length();
      if (d > 1e-4) sA.multiplyScalar(1 / d); else sA.set(0, 1, 0);
      const imp = 2.2 + Math.random() * 2.6;
      const piece = {
        obj: o, t: 0, smoke: 0.15 + Math.random() * 0.2,
        vel: new THREE.Vector3(
          sA.x * imp + e.vel.x * 0.6 + (Math.random() - 0.5),
          2.4 + Math.random() * 3.0,
          sA.z * imp + e.vel.z * 0.6 + (Math.random() - 0.5)),
        ang: new THREE.Vector3(
          (Math.random() - 0.5) * 12, (Math.random() - 0.5) * 12, (Math.random() - 0.5) * 12)
      };
      this.debris.push(piece);
    }
    this.scene.remove(g);
    while (this.debris.length > MAX_DEBRIS) {
      const d = this.debris.shift();
      this.scene.remove(d.obj);
    }
  }

  /* ---------------- main update ---------------- */
  update(dt, time, player) {
    if (dt > 0.05) dt = 0.05;
    this._updateProj(dt, player);
    for (let i = this.list.length - 1; i >= 0; i--) {
      const e = this.list[i];
      if (e.dead) {
        this._dying(e, dt);
        if (e.remove) this.list.splice(i, 1);
        continue;
      }
      this._ai(e, dt, time, player);
    }
    this._updateDebris(dt);
  }

  _dying(e, dt) {
    e.dieT -= dt;
    e.vel.y -= GRAV * 0.55 * dt;
    e.pos.addScaledVector(e.vel, dt);
    e.group.rotation.x += e.spin.x * dt;
    e.group.rotation.y += e.spin.y * dt;
    e.group.rotation.z += e.spin.z * dt;
    e.group.position.copy(e.pos);
    e.smokeT -= dt;
    if (e.smokeT <= 0) { e.smokeT = 0.07; this.fx.smokePuff(e.pos, 0.7); }
    const gy = this.world.floorAt(e.pos.x, e.pos.z, e.pos.y + 0.5, 1.2, 0.3);
    if (typeof gy === 'number' && e.pos.y <= gy + 0.15) { e.pos.y = gy + 0.15; e.vel.set(0, 0, 0); }
    if (e.dieT <= 0) { this._explode(e); e.remove = true; }
  }

  _updateDebris(dt) {
    for (let i = this.debris.length - 1; i >= 0; i--) {
      const d = this.debris[i];
      d.t += dt;
      if (d.t > 9) {
        const s = Math.max(0, d.obj.scale.x - dt * 0.55);
        d.obj.scale.setScalar(s);
        d.obj.position.y -= dt * 0.35;
        if (s < 0.04) { this.scene.remove(d.obj); this.debris.splice(i, 1); }
        continue;
      }
      d.vel.y -= GRAV * dt;
      d.obj.position.addScaledVector(d.vel, dt);
      d.obj.rotation.x += d.ang.x * dt;
      d.obj.rotation.y += d.ang.y * dt;
      d.obj.rotation.z += d.ang.z * dt;
      const gy = this.world.floorAt(d.obj.position.x, d.obj.position.z, d.obj.position.y + 0.4, 1.0, 0.15);
      const floor = (typeof gy === 'number') ? gy : 0;
      if (d.obj.position.y < floor + 0.06) {
        d.obj.position.y = floor + 0.06;
        if (d.vel.y < -1.4) { sA.set(0, 1, 0); this.fx.sparks(d.obj.position, sA, 4, 0.7); }
        d.vel.y = -d.vel.y * 0.32;
        d.vel.x *= 0.55; d.vel.z *= 0.55; d.ang.multiplyScalar(0.5);
        if (Math.abs(d.vel.y) < 0.45) { d.vel.y = 0; d.vel.x *= 0.85; d.vel.z *= 0.85; d.ang.multiplyScalar(0.8); }
      }
      d.smoke -= dt;
      if (d.smoke <= 0) { d.smoke = 0.35 + Math.random() * 0.35; this.fx.smokePuff(d.obj.position, 0.5); }
    }
  }

  /* ---------------- sensing ---------------- */
  _los(e, player) {
    sA.copy(e.pos); sA.y += e.eyeY;
    sB.copy(player.pos); sB.y -= 0.45;
    sC.subVectors(sB, sA);
    const dist = sC.length();
    if (dist < 0.05) return true;
    sC.multiplyScalar(1 / dist);
    const h = this.world.ray(sA, sC, dist);
    return !h || h.t > dist - 0.35;
  }

  _pickTarget(e) {
    for (let i = 0; i < 10; i++) {
      const a = Math.random() * TAU, r = 5 + Math.random() * 14, q = this._pp, k = q ? 0.45 : 0; // patrols drift toward the player
      const x = e.pos.x + (q ? (q.x - e.pos.x) * k : 0) + Math.cos(a) * r, z = e.pos.z + (q ? (q.z - e.pos.z) * k : 0) + Math.sin(a) * r;
      if (x < -46 || x > 46 || z < -46 || z > 46) continue;
      if (this.flow.free && !this.flow.free(x, z)) continue;
      e.tx = x; e.tz = z; e.retarget = 8 + Math.random() * 6;
      return;
    }
    e.tx = e.pos.x; e.tz = e.pos.z; e.retarget = 3;
  }

  /* ---------------- movement ---------------- */
  _moveGround(e, dt, vx, vz, speed) {
    const l = Math.hypot(vx, vz);
    if (l > 1e-5) { vx /= l; vz /= l; } else { vx = 0; vz = 0; }
    e.pos.x += vx * speed * dt;
    e.pos.z += vz * speed * dt;
    sA.set(e.pos.x, e.pos.y + 0.1, e.pos.z);
    this.world.move(sA, e.pos.x - vx * speed * dt, e.pos.z - vz * speed * dt, e.radius, e.height, 0.4);
    e.pos.x = sA.x; e.pos.z = sA.z;
    const gy = this.world.floorAt(e.pos.x, e.pos.z, e.pos.y + 0.6, 1.2, e.radius);
    if (typeof gy === 'number') e.pos.y += (gy - e.pos.y) * Math.min(1, dt * 8);
    e.pos.x = Math.max(-49, Math.min(49, e.pos.x));
    e.pos.z = Math.max(-49, Math.min(49, e.pos.z));
  }

  _moveDrone(e, dt, time, player) {
    const P = player.pos;
    const dx = P.x - e.pos.x, dz = P.z - e.pos.z;
    const dist = Math.hypot(dx, dz) || 1e-4;
    let tx, tz;
    if (e.sees) {
      e.orbit += e.orbitDir * 0.35 * dt;
      tx = P.x + Math.cos(e.orbit) * e.prefRange;
      tz = P.z + Math.sin(e.orbit) * e.prefRange;
    } else {
      this.flow.dir(e.pos.x, e.pos.z, sA);
      if (sA.x * sA.x + sA.z * sA.z < 1e-6) sA.set(dx / dist, 0, dz / dist);
      tx = e.pos.x + sA.x * 6; tz = e.pos.z + sA.z * 6;
    }
    sB.set(tx - e.pos.x, 0, tz - e.pos.z);
    const l = sB.length();
    if (l > 1e-4) sB.multiplyScalar(1 / l); else sB.set(0, 0, 0);
    sC.copy(sB);
    sD.set(e.pos.x, e.pos.y, e.pos.z);
    const h = this.world.ray(sD, sC, 3.0);
    if (h) { sE.set(-sC.z, 0, sC.x).multiplyScalar(e.orbitDir); sB.addScaledVector(sE, 1.5).normalize(); }
    const spd = e.speed * this.diff.speed * (e.state === 'attack' ? 0.8 : 1);
    sB.multiplyScalar(spd);
    e.stuck = e.sees ? 0 : Math.hypot(e.vel.x, e.vel.z) < 1.2 ? Math.min(3, (e.stuck || 0) + dt) : Math.max(0, (e.stuck || 0) - dt * 0.3);
    const hy = Math.max(2.2, Math.min(4.5, P.y + 1.2)) + e.stuck * 2 + Math.sin(time * 1.4 + e.bob) * 0.28;
    sB.y = (hy - e.pos.y) * 2.2;
    e.vel.lerp(sB, Math.min(1, dt * 2.2));
    sF.copy(e.vel).multiplyScalar(dt);
    const fl = sF.length();
    if (fl > 1e-5) {
      sF.multiplyScalar(1 / fl);
      const hit = this.world.ray(e.pos, sF, fl + 0.25);
      if (hit) { const vn = e.vel.x * hit.nx + e.vel.y * hit.ny + e.vel.z * hit.nz; if (vn < 0) { e.vel.x -= hit.nx * vn * 1.3; e.vel.y -= hit.ny * vn * 1.3; e.vel.z -= hit.nz * vn * 1.3; } }
      e.pos.addScaledVector(e.vel, dt);
    }
    e.pos.x = Math.max(-49, Math.min(49, e.pos.x));
    e.pos.z = Math.max(-49, Math.min(49, e.pos.z));
    e.pos.y = Math.max(1.2, Math.min(9, e.pos.y));
  }

  _separate(e, dt) {
    for (let i = 0; i < this.list.length; i++) {
      const o = this.list[i];
      if (o === e || o.dead) continue;
      const dx = e.pos.x - o.pos.x, dz = e.pos.z - o.pos.z;
      const d2 = dx * dx + dz * dz;
      const rr = (e.radius + o.radius) * 1.25;
      if (d2 < rr * rr && d2 > 1e-6) {
        const d = Math.sqrt(d2);
        const f = (rr - d) / rr * 3.2 * dt;
        e.pos.x += dx / d * f; e.pos.z += dz / d * f;
      }
    }
  }

  /* ---------------- AI ---------------- */
  _ai(e, dt, time, player) {
    const P = this._pp = player.pos;
    const dx = P.x - e.pos.x, dz = P.z - e.pos.z;
    const dist = Math.sqrt(dx * dx + dz * dz);
    e.hunt = (e.hunt ?? 5 + Math.random() * 7) - dt;
    if (e.state === 'patrol' && e.hunt <= 0) { e.state = 'chase'; e.lastSeen = time; }

    e.losT -= dt;
    if (e.losT <= 0) { e.losT = 0.15; e.sees = this._los(e, player); }
    if (e.sees) { e.lastSeen = time; e.lkx = P.x; e.lkz = P.z; }

    const facing = Math.cos(e.yaw - Math.atan2(dx, dz));
    const detect = e.sees && dist < e.view && (facing > -0.1 || dist < 12);

    let mvx = 0, mvz = 0, moving = false, speed = e.speed * this.diff.speed;

    switch (e.state) {
      case 'patrol': {
        e.retarget -= dt;
        const tdx = e.tx - e.pos.x, tdz = e.tz - e.pos.z;
        if (e.retarget <= 0 || tdx * tdx + tdz * tdz < 2.2) this._pickTarget(e);
        mvx = e.tx - e.pos.x; mvz = e.tz - e.pos.z; moving = true; speed *= 0.55;
        if (detect) { e.state = 'suspicious'; e.timer = 1.2; }
        break;
      }
      case 'suspicious': {
        e.timer -= dt;
        e.tYaw = Math.atan2(dx, dz);
        if (e.timer <= 0) {
          if (detect) { e.state = 'chase'; if (this.audio) this.audio.alert(e.pos); }
          else { e.state = 'search'; e.searchT = 5; e.tx = e.lkx; e.tz = e.lkz; }
        }
        break;
      }
      case 'chase': {
        e.tYaw = Math.atan2(dx, dz);
        if (e.type === 'drone') { moving = true; }
        else {
          this.flow.dir(e.pos.x, e.pos.z, sA);
          if (sA.x * sA.x + sA.z * sA.z < 1e-6) { sA.set(dx, 0, dz); }
          mvx = sA.x; mvz = sA.z; moving = true;
        }
        if (dist < e.range && e.sees) { e.state = 'attack'; e.fireT = 0.35; }
        else if (time - e.lastSeen > 25) { e.state = 'search'; e.searchT = 5; e.tx = e.lkx; e.tz = e.lkz; }
        break;
      }
      case 'attack': {
        e.tYaw = Math.atan2(dx, dz);
        if (e.type === 'drone') { moving = true; }
        else if (dist > e.range * 0.9) { mvx = dx; mvz = dz; moving = true; speed *= 0.7; }
        if (!e.sees) { e.state = 'search'; e.searchT = 5; e.tx = e.lkx; e.tz = e.lkz; e.tele = 0; }
        else if (dist > e.range * 1.3) e.state = 'chase';
        else {
          if (e.tele > 0) {
            e.tele -= dt;
            if (e.tele <= 0) {
              this._fire(e, player);
              if (e.burst > 1) { e.burst--; e.tele = 0.18; }
              else { e.burst = 0; e.tele = 0; e.fireT = e.cool * this.diff.cool * (0.8 + Math.random() * 0.5); }
            }
          } else {
            e.fireT -= dt;
            if (e.fireT <= 0) { e.burst = e.type === 'brute' ? 3 : 1; e.tele = 0.45; }
          }
        }
        break;
      }
      case 'evade': {
        e.evadeT -= dt;
        e.tYaw = Math.atan2(dx, dz);
        sE.set(-dz, 0, dx).normalize().multiplyScalar(e.evadeDir);
        mvx = sE.x; mvz = sE.z; moving = true; speed *= 1.15;
        if (e.evadeT <= 0) e.state = e.sees ? 'attack' : 'chase';
        break;
      }
      case 'search': {
        e.searchT -= dt;
        const sdx = e.tx - e.pos.x, sdz = e.tz - e.pos.z;
        if (sdx * sdx + sdz * sdz > 2.0) { mvx = sdx; mvz = sdz; moving = true; speed *= 0.75; }
        else e.tYaw += dt * 1.2;
        if (detect) { e.state = 'chase'; if (this.audio) this.audio.alert(e.pos); }
        else if (e.searchT <= 0) { e.state = 'patrol'; e.hunt = 2 + Math.random() * 3; this._pickTarget(e); }
        break;
      }
      default: e.state = 'patrol';
    }

    // yaw smoothing
    let dy = e.tYaw - e.yaw;
    while (dy > Math.PI) dy -= TAU; while (dy < -Math.PI) dy += TAU;
    e.yaw += dy * Math.min(1, dt * 6);

    // movement
    e.prev.copy(e.pos);
    if (moving) {
      if (e.type === 'drone') this._moveDrone(e, dt, time, player);
      else this._moveGround(e, dt, mvx, mvz, speed);
    } else if (e.type === 'drone') this._moveDrone(e, dt, time, player);
    this._separate(e, dt);
    e.vel.subVectors(e.pos, e.prev).multiplyScalar(1 / Math.max(1e-4, dt));

    // transform
    const g = e.group;
    g.position.copy(e.pos);
    if (e.type === 'drone') {
      sA.set(e.vel.x, 0, e.vel.z).applyAxisAngle(UP, -e.yaw);
      const tz = Math.max(-0.35, Math.min(0.35, -sA.x * 0.06));
      const tx = Math.max(-0.35, Math.min(0.35, sA.z * 0.06));
      const body = e.parts.body;
      body.rotation.z += (tz - body.rotation.z) * Math.min(1, dt * 5);
      body.rotation.x += (tx - body.rotation.x) * Math.min(1, dt * 5);
      for (let i = 0; i < 4; i++) {
        const r = e.parts['rotor' + i];
        r.rotation.y += dt * (36 + i * 1.7);
        r.rotation.x = -body.rotation.x * 0.6;
        r.rotation.z = -body.rotation.z * 0.6;
      }
      g.rotation.set(e.flinch * 0.4, e.yaw, 0);
    } else {
      g.rotation.set(0, e.yaw, 0);
      this._animLegs(e, dt);
      this._animHead(e, dt, player);
    }
    if (e.flinch > 0) { e.flinch -= dt * 2.2; if (e.flinch < 0) e.flinch = 0; }

    // weak spot world position
    if (e.weakR > 0) { e.weakWorld.copy(e.weakLocal); g.localToWorld(e.weakWorld); }

    // damage feedback
    if (e.flashT > 0) {
      e.flashT -= dt;
      if (!e._flashing && e.flashT > 0) {
        e._flashing = true;
        for (let i = 0; i < e.flashMeshes.length; i++) e.flashMeshes[i].mesh.material = this.M.flash;
      } else if (e.flashT <= 0 && e._flashing) {
        e._flashing = false;
        for (let i = 0; i < e.flashMeshes.length; i++) e.flashMeshes[i].mesh.material = e.flashMeshes[i].mat;
      }
    }
    const frac = e.hp / e.maxhp;
    if (frac < 0.5) {
      e.arcT -= dt;
      if (e.arcT <= 0) {
        e.arcT = 0.9 + Math.random() * 1.2;
        sA.copy(e.pos); sA.y += e.sphereY;
        this.fx.arc(sA);
      }
    }
    if (frac < 0.3) {
      e.smokeT -= dt;
      if (e.smokeT <= 0) {
        e.smokeT = 0.22 + Math.random() * 0.15;
        sA.copy(e.pos); sA.y += e.sphereY * 0.8;
        this.fx.smokePuff(sA, 0.55);
      }
    }
    this._setLens(e);
  }

  _setLens(e) {
    let m = this.M.lensP;
    if (e.tele > 0 || e.state === 'attack' || e.state === 'evade') m = this.M.lensR;
    else if (e.state !== 'patrol') m = this.M.lensA;
    if (e._lens === m) return;
    e._lens = m;
    for (let i = 0; i < e.lensMeshes.length; i++) e.lensMeshes[i].material = m;
  }

  _animHead(e, dt, player) {
    const head = e.parts.head;
    if (!head) return;
    sA.copy(player.pos); sA.y -= 0.25;
    e.group.worldToLocal(sA);
    const dx = sA.x, dy = sA.y - 1.40, dz = sA.z - 0.04;
    const yaw = Math.atan2(dx, dz);
    const pitch = -Math.atan2(dy, Math.hypot(dx, dz));
    const ty = Math.max(-1.1, Math.min(1.1, yaw));
    const tp = Math.max(-0.5, Math.min(0.5, pitch));
    head.rotation.y += (ty - head.rotation.y) * Math.min(1, dt * 5);
    head.rotation.x += (tp - head.rotation.x) * Math.min(1, dt * 5);
    const body = e.parts.body;
    if (body) body.rotation.y += (ty * 0.35 - body.rotation.y) * Math.min(1, dt * 3);
  }

  _animLegs(e, dt) {
    const legs = e.legs;
    if (!legs.length) return;
    const spd = Math.hypot(e.vel.x, e.vel.z);
    const cad = 1.4 + spd * 0.55;
    e.gait += dt * cad;
    const phase = e.gait % 1;
    const L1 = 0.52, L2 = 0.56;
    for (let i = 0; i < legs.length; i++) {
      const L = legs[i];
      const swinging = (L.phase === 0) ? (phase < 0.5) : (phase >= 0.5);
      // desired foot position (world)
      sA.copy(L.off).applyAxisAngle(UP, e.yaw);
      sB.set(e.pos.x + L.hip.x + sA.x, e.pos.y + 0.02, e.pos.z + L.hip.z + sA.z);
      if (L.planted) {
        if (swinging && sB.distanceToSquared(L.foot) > 0.10) {
          L.from.copy(L.foot); L.to.copy(sB); L.t = 0; L.planted = false;
        }
      }
      if (!L.planted) {
        L.t += dt * cad * 1.7;
        if (L.t >= 1) { L.t = 1; L.planted = true; L.foot.copy(L.to); }
        else {
          const s = L.t * L.t * (3 - 2 * L.t);
          L.foot.lerpVectors(L.from, L.to, s);
          L.foot.y += Math.sin(L.t * Math.PI) * 0.17;
        }
      }
      // two-bone IK in group-local space
      sD.copy(L.foot);
      e.group.worldToLocal(sD);
      sE.subVectors(sD, L.hip);
      const raw = sE.length() || 1e-5;
      sE.multiplyScalar(1 / raw);
      const dist = Math.max(Math.abs(L1 - L2) + 0.02, Math.min(L1 + L2 - 0.02, raw));
      sF.copy(L.bend);
      sF.addScaledVector(sE, -sF.dot(sE));
      if (sF.lengthSq() < 1e-6) sF.set(0, 0, 1); else sF.normalize();
      const ca = Math.max(-1, Math.min(1, (L1 * L1 + dist * dist - L2 * L2) / (2 * L1 * dist)));
      const A = Math.acos(ca);
      sG.copy(sE).multiplyScalar(Math.cos(A)).addScaledVector(sF, Math.sin(A)).normalize();
      sH.copy(L.hip).addScaledVector(sG, L1);
      _q.setFromUnitVectors(DOWN, sG);
      L.obj.quaternion.copy(_q);
      sF.subVectors(sD, sH);
      if (sF.lengthSq() < 1e-8) sF.copy(DOWN); else sF.normalize();
      _q2.setFromUnitVectors(DOWN, sF);
      _q.invert();
      L.knee.quaternion.copy(_q).multiply(_q2);
    }
  }

  /* ---------------- firing ---------------- */
  _fire(e, player) {
    const mz = (e.mzB.lengthSq() > 0) ? (e.mzIdx ? e.mzB : e.mzA) : e.mzA;
    e.mzIdx = e.mzIdx ? 0 : 1;
    e.group.updateMatrixWorld(true);
    sA.copy(mz);
    e.group.localToWorld(sA);
    sB.copy(player.pos); sB.y -= 0.35;
    const sp = player.vel ? Math.hypot(player.vel.x, player.vel.z) : 0;
    const spread = 0.020 + Math.min(0.075, sp * 0.011) + (e.type === 'drone' ? 0.010 : 0);
    sC.subVectors(sB, sA).normalize();
    sC.x += (Math.random() - 0.5) * spread * 2;
    sC.y += (Math.random() - 0.5) * spread * 1.4;
    sC.z += (Math.random() - 0.5) * spread * 2;
    sC.normalize();
    sA.addScaledVector(sC, 0.35);
    this._spawnProj(sA, sC, e.dmg * this.diff.dmg);
    this.fx.muzzle(sA, sC, 0xffa040);
    if (this.audio) this.audio.enemyShot(sA);
  }
}
