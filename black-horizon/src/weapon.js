import * as THREE from 'three';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';

/* ---------------------------------------------------------------- helpers */

const clamp = (v, a, b) => (v < a ? a : v > b ? b : v);
const lerp = (a, b, t) => a + (b - a) * t;
const smooth = (a, b, x) => { const t = clamp((x - a) / (b - a), 0, 1); return t * t * (3 - 2 * t); };

const _e = new THREE.Euler(), _q = new THREE.Quaternion();
const _v = new THREE.Vector3(), _s1 = new THREE.Vector3(1, 1, 1), _m4 = new THREE.Matrix4();
const UP = new THREE.Vector3(0, 1, 0);

function xf(g, x = 0, y = 0, z = 0, rx = 0, ry = 0, rz = 0) {
  if (x || y || z || rx || ry || rz) {
    _e.set(rx, ry, rz); _q.setFromEuler(_e); _v.set(x, y, z);
    _m4.compose(_v, _q, _s1); g.applyMatrix4(_m4);
  }
  return g;
}

/* chamfered box: octagonal outline extruded with a small bevel */
function cham(w, h, d, c) {
  c = Math.min(c === undefined ? 0.004 : c, w * 0.3, h * 0.3, d * 0.3);
  const hw = w / 2, hh = h / 2;
  const s = new THREE.Shape();
  s.moveTo(-hw + c, -hh); s.lineTo(hw - c, -hh); s.lineTo(hw, -hh + c); s.lineTo(hw, hh - c);
  s.lineTo(hw - c, hh); s.lineTo(-hw + c, hh); s.lineTo(-hw, hh - c); s.lineTo(-hw, -hh + c);
  s.closePath();
  const b = Math.min(c * 0.7, d * 0.22);
  const g = new THREE.ExtrudeGeometry(s, {
    depth: d - 2 * b, bevelEnabled: true, bevelThickness: b,
    bevelSize: b * 0.85, bevelSegments: 1, steps: 1, curveSegments: 1
  });
  g.translate(0, 0, -(d - 2 * b) / 2);
  return g;
}

/* side silhouette (z,y) extruded along X, bevelled */
function prof(pts, width, bevel) {
  const s = new THREE.Shape();
  s.moveTo(pts[0][0], pts[0][1]);
  for (let i = 1; i < pts.length; i++) s.lineTo(pts[i][0], pts[i][1]);
  s.closePath();
  const b = Math.min(bevel === undefined ? 0.003 : bevel, width * 0.25);
  const g = new THREE.ExtrudeGeometry(s, {
    depth: width - 2 * b, bevelEnabled: true, bevelThickness: b,
    bevelSize: b, bevelSegments: 1, steps: 1, curveSegments: 1
  });
  g.translate(0, 0, -(width - 2 * b) / 2);
  g.rotateY(-Math.PI / 2);
  return g;
}

/* capsule limb between two points */
function limb(a, b, r, seg) {
  const d = new THREE.Vector3().subVectors(b, a);
  const len = Math.max(d.length(), 0.002);
  const g = new THREE.CapsuleGeometry(r, len, 3, seg || 7);
  const q = new THREE.Quaternion().setFromUnitVectors(UP, d.normalize());
  const m = new THREE.Matrix4().compose(
    new THREE.Vector3().addVectors(a, b).multiplyScalar(0.5), q, new THREE.Vector3(1, 1, 1));
  g.applyMatrix4(m);
  return g;
}

/* orient a Y-axis geometry at pos along dir */
function tubeY(g, pos, dir) {
  const q = new THREE.Quaternion().setFromUnitVectors(UP, dir);
  const m = new THREE.Matrix4().compose(pos, q, new THREE.Vector3(1, 1, 1));
  g.applyMatrix4(m);
  return g;
}

/* tapered sleeve with fold bumps, open at wrist, capped at free end */
function sleeveGeo(len, r0, r1, folds) {
  const pts = [], N = 18;
  for (let i = 0; i <= N; i++) {
    const t = i / N;
    let r = r0 + (r1 - r0) * t;
    r *= 1 + folds * 0.055 * Math.sin(t * Math.PI * 5.5) * (0.35 + 0.65 * t);
    pts.push(new THREE.Vector2(Math.max(0.006, r), t * len));
  }
  pts.push(new THREE.Vector2(0.0, len));
  return new THREE.LatheGeometry(pts, 14);
}

/* 512px procedural scratch / grain / smudge map */
function surfaceTex(size, seed) {
  const cv = document.createElement('canvas'); cv.width = cv.height = size;
  const g = cv.getContext('2d');
  g.fillStyle = '#808080'; g.fillRect(0, 0, size, size);
  let s = seed >>> 0;
  const rnd = () => { s = (s * 1664525 + 1013904223) >>> 0; return s / 4294967296; };
  const img = g.getImageData(0, 0, size, size), d = img.data;
  for (let i = 0; i < d.length; i += 4) {
    const n = (rnd() - 0.5) * 52;
    d[i] += n; d[i + 1] += n; d[i + 2] += n;
  }
  g.putImageData(img, 0, 0);
  for (let i = 0; i < 30; i++) {
    const x = rnd() * size, y = rnd() * size, r = 18 + rnd() * 95;
    const gr = g.createRadialGradient(x, y, 0, x, y, r);
    const v = rnd() < 0.5 ? 255 : 0;
    gr.addColorStop(0, 'rgba(' + v + ',' + v + ',' + v + ',0.11)');
    gr.addColorStop(1, 'rgba(' + v + ',' + v + ',' + v + ',0)');
    g.fillStyle = gr; g.beginPath(); g.arc(x, y, r, 0, 6.2832); g.fill();
  }
  for (let i = 0; i < 90; i++) {
    const x = rnd() * size, y = rnd() * size, a = rnd() * 6.2832, l = 8 + rnd() * 130;
    g.strokeStyle = 'rgba(255,255,255,' + (0.04 + rnd() * 0.17).toFixed(3) + ')';
    g.lineWidth = rnd() < 0.8 ? 1 : 2;
    g.beginPath(); g.moveTo(x, y); g.lineTo(x + Math.cos(a) * l, y + Math.sin(a) * l); g.stroke();
  }
  const t = new THREE.CanvasTexture(cv);
  t.wrapS = t.wrapT = THREE.RepeatWrapping;
  t.anisotropy = 4;
  return t;
}

/* non-indexed, position/normal/uv only */
function prep(g) {
  let n = g.index ? g.toNonIndexed() : g;
  if (n !== g) g.dispose();
  const keep = ['position', 'normal', 'uv'];
  for (const k of Object.keys(n.attributes)) if (keep.indexOf(k) < 0) n.deleteAttribute(k);
  if (!n.attributes.normal) n.computeVertexNormals();
  if (!n.attributes.uv) {
    n.setAttribute('uv', new THREE.BufferAttribute(new Float32Array(n.attributes.position.count * 2), 2));
  }
  n.clearGroups();
  return n;
}

function mergeBag(list, mat, parent, order) {
  if (!list || !list.length || !mat) return null;
  const prepped = [];
  for (let i = 0; i < list.length; i++) prepped.push(prep(list[i]));
  const merged = mergeGeometries(prepped, false);
  for (let i = 0; i < prepped.length; i++) prepped[i].dispose();
  if (!merged) return null;
  const m = new THREE.Mesh(merged, mat);
  m.castShadow = false; m.receiveShadow = true; m.frustumCulled = false;
  if (order) m.renderOrder = order;
  parent.add(m);
  return m;
}

/* critically/under damped 3-axis spring */
class Spring {
  constructor(k, z) {
    this.k = k; this.c = 2 * z * Math.sqrt(k);
    this.p = [0, 0, 0]; this.v = [0, 0, 0]; this.t = [0, 0, 0];
  }
  step(h) {
    for (let i = 0; i < 3; i++) {
      const a = -this.k * (this.p[i] - this.t[i]) - this.c * this.v[i];
      this.v[i] += a * h; this.p[i] += this.v[i] * h;
    }
  }
  kick(i, amt) { this.v[i] += amt; }
}

/* --------------------------------------------------------------- weapon */

const SIGHT_Y = 0.0915, SIGHT_Z = -0.020;

export class Weapon {
  constructor(mats) {
    this.mats = mats || {};
    this.sightY = SIGHT_Y; this.sightZ = SIGHT_Z;

    this.ammo = -1; this.ammoMax = 30;
    this.heat = 0; this.leverKick = 0; this.coilKick = 0;
    this.reloading = false; this.reloadT = 0; this.reloadDur = 1.6;

    this.sPos = new Spring(760, 0.95);
    this.sRot = new Spring(900, 0.72);
    this.sSway = new Spring(190, 1.0);
    this.sRun = new Spring(120, 1.0);

    this._cA = new THREE.Color(0xff9a3c);
    this._cB = new THREE.Color(0xfff3e0);
    this._cT = new THREE.Color();

    this._materials();
    this._build();
    this.setAmmo(30, 30);
    this.setHeat(0);
  }

  /* ---------------------------------------------------------- materials */
  _materials() {
    const tA = surfaceTex(512, 1337); tA.repeat.set(3, 3);
    const tB = surfaceTex(512, 90211); tB.repeat.set(7, 7);

    this.matGun = new THREE.MeshStandardMaterial({
      color: 0x23262a, metalness:0.9, roughness:0.38,
      roughnessMap: tA, bumpMap: tA, bumpScale: 0.0013
    });
    this.matPoly = new THREE.MeshStandardMaterial({
      color: 0x121315, metalness:0.06, roughness:0.62,
      roughnessMap: tB, bumpMap: tB, bumpScale: 0.0018
    });
    this.matSteel = new THREE.MeshStandardMaterial({ color: 0x8b8f94, metalness:1.0, roughness:0.30 });
    this.matAmber = new THREE.MeshStandardMaterial({ color: 0xa8641f, metalness:0.9, roughness:0.35 });
    this.matGlow = new THREE.MeshStandardMaterial({
      color: 0x000000, emissive: 0xff9a3c, emissiveIntensity: 0.6, metalness: 0.0, roughness: 0.45
    });
    this.matCell = new THREE.MeshStandardMaterial({
      color: 0x000000, emissive: 0xff9a3c, emissiveIntensity: 1.0, metalness: 0.0, roughness: 0.40
    });
    this.matGlass = new THREE.MeshStandardMaterial({
      color: 0x9fc4d4, metalness: 0.0, roughness: 0.06, transparent: true,
      opacity: 0.16, side: THREE.DoubleSide, depthWrite: false
    });
    this.matHand = new THREE.MeshStandardMaterial({ color: 0x17181b, metalness: 0.0, roughness: 0.78 });

    const dc = document.createElement('canvas'); dc.width = 256; dc.height = 128;
    this.dispCv = dc; this.dispCtx = dc.getContext('2d');
    this.dispTex = new THREE.CanvasTexture(dc);
    this.dispTex.colorSpace = THREE.SRGBColorSpace;
    this.matDisp = new THREE.MeshStandardMaterial({
      color: 0x050505, emissive: 0xffffff, emissiveMap: this.dispTex,
      emissiveIntensity: 1.5, metalness: 0.0, roughness: 0.30
    });

    this.matRet = new THREE.MeshBasicMaterial({
      map: this._reticleTex(), transparent: true, blending: THREE.AdditiveBlending,
      depthTest: true, depthWrite: false, side: THREE.DoubleSide
    });
  }

  _reticleTex() {
    const cv = document.createElement('canvas'); cv.width = cv.height = 128;
    const c = cv.getContext('2d');
    c.clearRect(0, 0, 128, 128);
    c.strokeStyle = '#ff9a3c'; c.lineWidth = 3;
    c.beginPath(); c.arc(64, 64, 36, 0, 6.2832); c.stroke();
    c.lineWidth = 2;
    for (let i = 0; i < 4; i++) {
      const a = i * Math.PI / 2;
      c.beginPath();
      c.moveTo(64 + Math.cos(a) * 44, 64 + Math.sin(a) * 44);
      c.lineTo(64 + Math.cos(a) * 58, 64 + Math.sin(a) * 58);
      c.stroke();
    }
    c.fillStyle = '#ffd9a8';
    c.beginPath(); c.arc(64, 64, 5, 0, 6.2832); c.fill();
    const t = new THREE.CanvasTexture(cv);
    t.colorSpace = THREE.SRGBColorSpace;
    return t;
  }

  /* ------------------------------------------------------------- build */
  _build() {
    const G = this.group = new THREE.Group();
    const bag = {};
    const put = (k, g) => { (bag[k] || (bag[k] = [])).push(g); };
    const add = (k, g, x, y, z, rx, ry, rz) => { put(k, xf(g, x, y, z, rx, ry, rz)); };

    /* ---- receiver (sculpted side silhouette) ---- */
    const RECV = [
      [0.118, -0.016], [0.118, 0.026], [0.086, 0.040], [0.030, 0.046],
      [-0.050, 0.046], [-0.110, 0.040], [-0.168, 0.030], [-0.176, 0.004],
      [-0.170, -0.026], [-0.110, -0.040], [-0.030, -0.048], [0.040, -0.046],
      [0.092, -0.038]
    ];
    put('gun', prof(RECV, 0.052, 0.004));
    add('poly', cham(0.005, 0.030, 0.120, 0.002), 0.0265, 0.004, -0.020);
    add('poly', cham(0.005, 0.030, 0.120, 0.002), -0.0265, 0.004, -0.020);
    add('steel', cham(0.004, 0.020, 0.048, 0.001), 0.0272, 0.012, -0.030);
    add('amber', cham(0.006, 0.006, 0.090, 0.001), 0.0, 0.0455, -0.060);

    /* ---- upper rail : base + 14 teeth (14 slots) ---- */
    add('gun', cham(0.030, 0.010, 0.210, 0.002), 0, 0.050, -0.030);
    for (let i = 0; i < 14; i++) add('gun', cham(0.036, 0.007, 0.0075, 0.0015), 0, 0.0575, 0.055 - i * 0.0135);

    /* ---- ventilated shroud : 8 bars + rings ---- */
    for (let i = 0; i < 8; i++) {
      const a = i * Math.PI / 4;
      add('gun', cham(0.011, 0.0075, 0.300, 0.002),
        Math.cos(a) * 0.0335, Math.sin(a) * 0.0335, -0.325, 0, 0, a - Math.PI / 2);
    }
    const ringZ = [-0.196, -0.276, -0.356, -0.436];
    for (let i = 0; i < ringZ.length; i++) add('gun', new THREE.TorusGeometry(0.0355, 0.0045, 4, 8), 0, 0, ringZ[i]);
    add('steel', new THREE.TorusGeometry(0.0360, 0.0060, 4, 8), 0, 0, -0.180);
    add('steel', new THREE.TorusGeometry(0.0340, 0.0060, 4, 8), 0, 0, -0.470);
    add('steel', new THREE.CylinderGeometry(0.0115, 0.0115, 0.360, 10), 0, 0, -0.330, Math.PI / 2, 0, 0);

    /* ---- inner glowing coil ---- */
    add('poly', new THREE.CylinderGeometry(0.0145, 0.0145, 0.270, 10), 0, 0, -0.320, Math.PI / 2, 0, 0);
    for (let i = 0; i < 6; i++) add('glow', new THREE.TorusGeometry(0.0205, 0.0032, 6, 16), 0, 0, -0.212 - i * 0.043);

    /* ---- three prong emitter nozzle + recessed lens ---- */
    for (let i = 0; i < 3; i++) {
      const a = Math.PI / 2 + i * 2.0944;
      add('gun', cham(0.014, 0.017, 0.150, 0.003),
        Math.cos(a) * 0.020, Math.sin(a) * 0.020, -0.545, 0, 0, a - Math.PI / 2);
    }
    add('amber', new THREE.TorusGeometry(0.0240, 0.0050, 4, 8), 0, 0, -0.492);
    const lp = [];
    for (let i = 0; i <= 10; i++) {
      const t = i / 10;
      lp.push(new THREE.Vector2(Math.max(0.0008, t * 0.0140), 0.0070 * (t * t - 1)));
    }
    lp.push(new THREE.Vector2(0.0158, 0.0));
    const lens = new THREE.LatheGeometry(lp, 16);
    lens.rotateX(-Math.PI / 2); lens.translate(0, 0, -0.548);
    put('glow', lens);

    /* ---- grip ---- */
    const GRIP = [
      [0.062, -0.036], [0.088, -0.060], [0.094, -0.098], [0.084, -0.130],
      [0.054, -0.146], [0.028, -0.140], [0.020, -0.116], [0.030, -0.078],
      [0.030, -0.048], [0.024, -0.036]
    ];
    put('gun', prof(GRIP, 0.030, 0.004));
    for (let i = 0; i < 5; i++) {
      add('poly', cham(0.034, 0.005, 0.010, 0.0015), 0, -0.062 - i * 0.016, 0.058 - i * 0.001, -0.24, 0, 0);
    }

    /* ---- trigger guard + trigger ---- */
    const tg = new THREE.CatmullRomCurve3([
      new THREE.Vector3(0, -0.040, 0.004), new THREE.Vector3(0, -0.056, -0.014),
      new THREE.Vector3(0, -0.062, -0.036), new THREE.Vector3(0, -0.050, -0.052),
      new THREE.Vector3(0, -0.036, -0.054)
    ]);
    put('gun', new THREE.TubeGeometry(tg, 22, 0.005, 6, false));
    add('steel', cham(0.008, 0.024, 0.007, 0.002), 0, -0.052, -0.014, 0.22, 0, 0);

    /* ---- skeletal stock / rear block ---- */
    add('gun', cham(0.030, 0.013, 0.072, 0.003), 0, 0.019, 0.126);
    add('gun', cham(0.030, 0.013, 0.072, 0.003), 0, -0.027, 0.126);
    add('gun', cham(0.008, 0.050, 0.013, 0.002), 0.013, -0.004, 0.098);
    add('gun', cham(0.008, 0.050, 0.013, 0.002), -0.013, -0.004, 0.098);
    add('gun', cham(0.008, 0.050, 0.013, 0.002), 0.013, -0.004, 0.152);
    add('gun', cham(0.008, 0.050, 0.013, 0.002), -0.013, -0.004, 0.152);
    add('poly', cham(0.038, 0.064, 0.012, 0.004), 0, -0.004, 0.164);
    add('poly', cham(0.026, 0.012, 0.050, 0.003), 0, 0.030, 0.126);

    /* ---- holographic reflex sight ---- */
    add('gun', cham(0.036, 0.012, 0.062, 0.003), 0, 0.066, SIGHT_Z);
    add('gun', cham(0.006, 0.044, 0.056, 0.002), 0.018, 0.092, SIGHT_Z);
    add('gun', cham(0.006, 0.044, 0.056, 0.002), -0.018, 0.092, SIGHT_Z);
    add('gun', cham(0.042, 0.009, 0.056, 0.002), 0, 0.116, SIGHT_Z);
    add('amber', cham(0.044, 0.004, 0.010, 0.001), 0, 0.072, SIGHT_Z + 0.026);

    const glass = new THREE.Mesh(new THREE.PlaneGeometry(0.030, 0.040), this.matGlass);
    glass.position.set(0, SIGHT_Y, SIGHT_Z - 0.002);
    glass.rotation.x = 0.05;
    glass.castShadow = false; glass.receiveShadow = true; glass.frustumCulled = false;
    glass.renderOrder = 3;
    G.add(glass);

    const ret = new THREE.Mesh(new THREE.PlaneGeometry(0.028, 0.028), this.matRet);
    ret.position.set(0, SIGHT_Y, SIGHT_Z - 0.010);
    ret.castShadow = false; ret.receiveShadow = true; ret.frustumCulled = false;
    ret.renderOrder = 2;
    G.add(ret);

    /* ---- ammo display housing (left rear, faces player) ---- */
    const DRX = -0.20, DRY = -0.55, DRZ = 0.08;
    add('gun', cham(0.056, 0.034, 0.016, 0.003), -0.032, 0.024, 0.050, DRX, DRY, DRZ);
    const anchor = new THREE.Group();
    anchor.position.set(-0.032, 0.024, 0.050);
    anchor.rotation.set(DRX, DRY, DRZ);
    G.add(anchor);
    const scr = new THREE.Mesh(new THREE.PlaneGeometry(0.046, 0.024), this.matDisp);
    scr.position.set(0, 0, 0.0092);
    scr.castShadow = false; scr.receiveShadow = true; scr.frustumCulled = false;
    anchor.add(scr);

    /* ---- cables ---- */
    const cable = (pts, r) => {
      const cs = [];
      for (let i = 0; i < pts.length; i++) cs.push(new THREE.Vector3(pts[i][0], pts[i][1], pts[i][2]));
      return new THREE.TubeGeometry(new THREE.CatmullRomCurve3(cs), 20, r, 6, false);
    };
    put('poly', cable([[0.024, 0.014, -0.055], [0.034, 0.004, -0.100], [0.032, -0.012, -0.150], [0.026, -0.016, -0.196]], 0.0035));
    put('poly', cable([[-0.024, 0.010, -0.060], [-0.034, -0.002, -0.110], [-0.030, -0.018, -0.160], [-0.024, -0.020, -0.196]], 0.0030));
    put('poly', cable([[0.020, 0.030, -0.010], [0.030, 0.036, -0.040], [0.026, 0.030, -0.070], [0.018, 0.020, -0.086]], 0.0028));

    /* ---- 16 hex screws ---- */
    const screw = (x, y, z, rx, ry, rz) =>
      put('steel', xf(new THREE.CylinderGeometry(0.0038, 0.0038, 0.0032, 6), x, y, z, rx, ry, rz));
    const sp = [[0.090, 0.014], [-0.020, 0.020], [-0.110, 0.010], [-0.150, -0.014]];
    for (let s = 0; s < 2; s++) for (let i = 0; i < sp.length; i++) {
      screw((s ? -1 : 1) * 0.0268, sp[i][1], sp[i][0], 0, 0, Math.PI / 2);
    }
    screw(0, 0.0385, -0.236, 0, 0, 0);
    screw(0, 0.0385, -0.396, 0, 0, 0);
    screw(0.0385, 0, -0.316, 0, 0, Math.PI / 2);
    screw(-0.0385, 0, -0.316, 0, 0, Math.PI / 2);
    screw(0.0165, -0.004, 0.126, 0, 0, Math.PI / 2);
    screw(-0.0165, -0.004, 0.126, 0, 0, Math.PI / 2);
    screw(0.014, 0.066, 0.004, 0, 0, 0);
    screw(-0.014, 0.066, 0.004, 0, 0, 0);

    /* ---- static merge (gun/poly/steel/amber/glow) ---- */
    mergeBag(bag.gun, this.matGun, G);
    mergeBag(bag.poly, this.matPoly, G);
    mergeBag(bag.steel, this.matSteel, G);
    mergeBag(bag.amber, this.matAmber, G);
    mergeBag(bag.glow, this.matGlow, G);

    /* ---- right hand (static, merged with weapon) ---- */
    const RH = this._rightHand();
    mergeBag(RH, this.matHand, G);

    /* ---- energy cell ---- */
    this.cellHome = new THREE.Vector3(0, -0.048, 0.008);
    this.cellRotX = 0.22;
    this.cell = new THREE.Group();
    this.cell.position.copy(this.cellHome);
    this.cell.rotation.x = this.cellRotX;
    G.add(this.cell);
    const cb = { amber: [], gun: [] };
    cb.amber.push(cham(0.040, 0.086, 0.040, 0.005).translate(0, -0.047, 0));
    cb.amber.push(cham(0.030, 0.006, 0.006, 0.001).translate(0, -0.028, -0.020));
    cb.amber.push(cham(0.030, 0.006, 0.006, 0.001).translate(0, -0.048, -0.020));
    cb.amber.push(cham(0.030, 0.006, 0.006, 0.001).translate(0, -0.068, -0.020));
    cb.gun.push(cham(0.044, 0.012, 0.044, 0.003).translate(0, -0.006, 0));
    cb.gun.push(cham(0.036, 0.010, 0.036, 0.003).translate(0, -0.092, 0));
    cb.gun.push(cham(0.006, 0.056, 0.022, 0.001).translate(-0.019, -0.050, 0));
    mergeBag(cb.amber, this.matAmber, this.cell);
    mergeBag(cb.gun, this.matGun, this.cell);
    const wg = cham(0.005, 0.052, 0.018, 0.0015); wg.translate(0, 0.026, 0);
    this.cellWin = new THREE.Mesh(wg, this.matCell);
    this.cellWin.position.set(-0.0215, -0.078, 0);
    this.cellWin.castShadow = false; this.cellWin.receiveShadow = true; this.cellWin.frustumCulled = false;
    this.cell.add(this.cellWin);

    /* ---- charging lever ---- */
    this.lever = new THREE.Group();
    this.lever.position.set(0.028, 0.014, 0.010);
    G.add(this.lever);
    const lb = { gun: [], amber: [] };
    lb.gun.push(xf(cham(0.010, 0.010, 0.070, 0.002), 0.004, 0, 0.030));
    lb.gun.push(xf(new THREE.CylinderGeometry(0.009, 0.009, 0.014, 10), 0, 0, 0, 0, 0, Math.PI / 2));
    lb.amber.push(xf(cham(0.016, 0.016, 0.014, 0.003), 0.004, 0, 0.068));
    mergeBag(lb.gun, this.matGun, this.lever);
    mergeBag(lb.amber, this.matAmber, this.lever);

    /* ---- left hand (animated group) ---- */
    this.lhHome = new THREE.Vector3(-0.048, -0.072, -0.252);
    this.leftHand = new THREE.Group();
    this.leftHand.position.copy(this.lhHome);
    G.add(this.leftHand);
    const LH = this._leftHand();
    for (let i = 0; i < LH.length; i++) LH[i].translate(-this.lhHome.x, -this.lhHome.y, -this.lhHome.z);
    mergeBag(LH, this.matHand, this.leftHand);

    /* ---- anchors ---- */
    this.muzzle = new THREE.Object3D();
    this.muzzle.position.set(0, 0, -0.628);
    G.add(this.muzzle);
    this.eject = new THREE.Object3D();
    this.eject.position.set(0.030, 0.014, -0.030);
    G.add(this.eject);
  }

  _rightHand() {
    const o = [];
    o.push(xf(cham(0.030, 0.086, 0.058, 0.012), 0.032, -0.088, 0.062, -0.24, 0, 0.16));
    o.push(xf(new THREE.SphereGeometry(0.020, 10, 8), 0.028, -0.050, 0.072));
    for (let i = 0; i < 4; i++) {
      const y0 = -0.055 - i * 0.0205, R = 0.0290 - i * 0.0013;
      const a = [-0.12, -1.18, -2.22];
      const p0 = new THREE.Vector3(Math.cos(a[0]) * R, y0, 0.056 + Math.sin(a[0]) * R);
      const p1 = new THREE.Vector3(Math.cos(a[1]) * R, y0 - 0.004, 0.056 + Math.sin(a[1]) * R);
      const p2 = new THREE.Vector3(Math.cos(a[2]) * R, y0 - 0.009, 0.056 + Math.sin(a[2]) * R);
      o.push(limb(p0, p1, 0.0098 - i * 0.0007));
      o.push(limb(p1, p2, 0.0086 - i * 0.0007));
      o.push(xf(new THREE.SphereGeometry(0.0104 - i * 0.0007, 8, 6), p0.x, p0.y, p0.z));
    }
    const t0 = new THREE.Vector3(0.032, -0.046, 0.082);
    const t1 = new THREE.Vector3(0.026, -0.030, 0.058);
    const t2 = new THREE.Vector3(0.012, -0.026, 0.040);
    o.push(limb(t0, t1, 0.0116)); o.push(limb(t1, t2, 0.0100));
    const w = new THREE.Vector3(0.052, -0.114, 0.106);
    const d = new THREE.Vector3(0.40, -0.46, 0.79).normalize();
    o.push(tubeY(new THREE.CylinderGeometry(0.031, 0.034, 0.042, 12), w, d));
    o.push(tubeY(new THREE.TorusGeometry(0.032, 0.008, 6, 14).rotateX(Math.PI / 2),
      w.clone().addScaledVector(d, 0.014), d));
    o.push(tubeY(sleeveGeo(0.36, 0.040, 0.068, 1.0), w.clone().addScaledVector(d, 0.012), d));
    return o;
  }

  _leftHand() {
    const o = [];
    o.push(xf(cham(0.064, 0.028, 0.072, 0.011), 0.000, -0.058, -0.300, 0.06, 0, 0.20));
    o.push(xf(new THREE.SphereGeometry(0.021, 10, 8), -0.026, -0.056, -0.268));
    for (let i = 0; i < 4; i++) {
      const z = -0.272 - i * 0.019;
      const b = new THREE.Vector3(-0.022, -0.052, z);
      const m = new THREE.Vector3(-0.046, -0.026, z - 0.001);
      const t = new THREE.Vector3(-0.046, 0.006, z - 0.002);
      o.push(limb(b, m, 0.0092 - i * 0.0005));
      o.push(limb(m, t, 0.0082 - i * 0.0005));
      o.push(xf(new THREE.SphereGeometry(0.0098 - i * 0.0005, 8, 6), b.x, b.y, b.z));
    }
    const t0 = new THREE.Vector3(-0.006, -0.056, -0.262);
    const t1 = new THREE.Vector3(0.016, -0.040, -0.276);
    const t2 = new THREE.Vector3(0.034, -0.018, -0.286);
    o.push(limb(t0, t1, 0.0112)); o.push(limb(t1, t2, 0.0096));
    const w = new THREE.Vector3(-0.048, -0.072, -0.252);
    const d = new THREE.Vector3(-0.34, -0.34, 0.88).normalize();
    o.push(tubeY(new THREE.CylinderGeometry(0.030, 0.033, 0.040, 12), w, d));
    o.push(tubeY(new THREE.TorusGeometry(0.031, 0.008, 6, 14).rotateX(Math.PI / 2),
      w.clone().addScaledVector(d, 0.014), d));
    o.push(tubeY(sleeveGeo(0.52, 0.039, 0.070, 1.0), w.clone().addScaledVector(d, 0.012), d));
    return o;
  }

  /* ------------------------------------------------------------- public */

  setAmmo(n, max) {
    max = Math.max(1, max || this.ammoMax || 30);
    n = clamp(Math.round(n || 0), 0, max);
    if (n === this.ammo && max === this.ammoMax) return;
    this.ammo = n; this.ammoMax = max;
    this._drawDisplay();
    const f = n / max;
    this.cellWin.scale.y = clamp(f, 0.04, 1);
    this.matCell.emissiveIntensity = 0.35 + f * 1.5;
  }

  _drawDisplay() {
    const c = this.dispCtx, W = 256, H = 128;
    c.fillStyle = '#000000'; c.fillRect(0, 0, W, H);
    c.strokeStyle = '#2a1a08'; c.lineWidth = 4; c.strokeRect(3, 3, W - 6, H - 6);
    c.textBaseline = 'alphabetic';
    c.fillStyle = '#ffb257';
    c.font = 'bold 76px "Courier New",monospace';
    c.textAlign = 'right';
    c.fillText(String(this.ammo), 150, 78);
    c.font = 'bold 26px "Courier New",monospace';
    c.fillStyle = '#7a4d1c';
    c.textAlign = 'left';
    c.fillText('/' + this.ammoMax, 158, 78);
    const segs = 10, filled = Math.round((this.ammo / this.ammoMax) * segs);
    for (let i = 0; i < segs; i++) {
      c.fillStyle = i < filled ? '#ffb257' : '#1d1206';
      c.fillRect(16 + i * 23, 92, 18, 20);
    }
    this.dispTex.needsUpdate = true;
  }

  setHeat(h) {
    this.heat = clamp(h || 0, 0, 1);
    this._applyGlow();
  }

  _applyGlow() {
    const h = this.heat;
    this._cT.copy(this._cA).lerp(this._cB, h * h * 0.85 + h * 0.15);
    this.matGlow.emissive.copy(this._cT);
    this.matGlow.emissiveIntensity = 0.6 + h * 9 + this.coilKick * 2.5;
    this.matCell.emissive.copy(this._cT);
  }

  fire() {
    const r = Math.random();
    this.sPos.kick(2, 1.72 + r * 0.36);      // ~0.05-0.07 m back
    this.sPos.kick(1, 0.22 + r * 0.14);
    this.sRot.kick(0, 2.15 + r * 0.55);      // ~3-5 deg up
    this.sRot.kick(1, (Math.random() - 0.5) * 1.15);
    this.sRot.kick(2, (Math.random() - 0.5) * 1.45);
    this.leverKick = 1;
    this.coilKick = 1;
    this.heat = clamp(this.heat + 0.055, 0, 1);
  }

  startReload(dur) {
    this.reloadDur = Math.max(0.25, dur || 1.7);
    this.reloadT = 0;
    this.reloading = true;
  }

  /* -------------------------------------------------------------- update */
  update(dt, s) {
    s = s || {};
    dt = clamp(dt || 0.0166, 0, 0.1);
    const speed = clamp(s.speed || 0, 0, 1);
    const run = clamp(s.run || 0, 0, 1);
    const aim = clamp(s.aim || 0, 0, 1);
    const crouch = clamp(s.crouch || 0, 0, 1);
    const air = !!s.air;
    const lookX = s.lookX || 0, lookY = s.lookY || 0;
    const bob = s.bobPhase || 0, time = s.time || 0, land = s.landKick || 0;

    /* spring targets */
    this.sSway.t[0] = clamp(-lookX * 0.055, -0.022, 0.022);
    this.sSway.t[1] = clamp(lookY * 0.045, -0.018, 0.018);
    this.sSway.t[2] = clamp(-lookX * 0.30, -0.10, 0.10);
    this.sRun.t[0] = run;

    /* sub-stepped at 1/120 s */
    const n = Math.max(1, Math.min(10, Math.ceil(dt * 120)));
    const h = dt / n;
    for (let i = 0; i < n; i++) {
      this.sPos.step(h); this.sRot.step(h); this.sSway.step(h); this.sRun.step(h);
    }

    const r = this.sRun.p[0], sw = this.sSway.p, rp = this.sPos.p, rr = this.sRot.p;

    /* base pose : hip -> aim (sight exactly on axis at z -0.3) */
    let px = lerp(0.17, 0.0, aim);
    let py = lerp(-0.165, -this.sightY, aim);
    let pz = lerp(-0.36, -0.30 - this.sightZ, aim);
    let rx = 0, ry = 0, rz = 0;

    /* figure-eight bob, -85% when aiming */
    const amp = (0.0055 + 0.0165 * speed + 0.0105 * r) * (1 - 0.85 * aim);
    px += Math.sin(bob) * amp;
    py += Math.sin(bob * 2) * amp * 0.55 - amp * 0.25;
    pz += Math.cos(bob * 2) * amp * 0.35;
    rz += Math.sin(bob) * amp * 2.2;
    ry += Math.cos(bob) * amp * 1.2;
    rx += Math.sin(bob * 2) * amp * 1.0;

    /* run pose : lowered, yawed inward */
    py -= 0.030 * r; pz += 0.035 * r; px += 0.018 * r;
    ry += 0.24 * r; rz -= 0.14 * r; rx += 0.06 * r;

    /* crouch / air */
    py += 0.012 * crouch; rx -= 0.030 * crouch;
    if (air) { rx -= 0.050; rz += 0.050; py += 0.010; }

    /* breathing idle */
    const br = 1 - 0.6 * aim;
    py += Math.sin(time * 1.15) * 0.0022 * br;
    px += Math.sin(time * 0.73 + 1.1) * 0.0018 * br;
    rx += Math.sin(time * 1.15 + 0.7) * 0.0045 * br;
    ry += Math.sin(time * 0.61) * 0.0035 * br;

    /* look sway : lag opposite the mouse, plus roll */
    px += sw[0] * (1 - 0.45 * aim);
    py += sw[1] * (1 - 0.45 * aim);
    rz += sw[2];
    rx += sw[1] * 0.6;

    /* recoil */
    pz += rp[2]; py += rp[1];
    rx += rr[0]; ry += rr[1]; rz += rr[2];

    /* landing */
    py -= land * 0.020; rx += land * 0.060; pz += land * 0.012;

    /* ---- reload sequence ---- */
    let leverRot = 0.34 * this.leverKick;
    if (this.reloading) {
      this.reloadT += dt;
      const t = clamp(this.reloadT / this.reloadDur, 0, 1);
      const tilt = smooth(0, 0.14, t) * (1 - smooth(0.84, 1, t));
      rz += 0.26 * tilt; rx += 0.20 * tilt; ry -= 0.10 * tilt;
      py -= 0.030 * tilt; pz += 0.020 * tilt;

      const out = smooth(0.10, 0.38, t), inn = smooth(0.46, 0.70, t);
      const drop = out * (1 - inn);
      this.cell.position.set(
        this.cellHome.x - 0.030 * drop,
        this.cellHome.y - 0.120 * drop,
        this.cellHome.z + 0.012 * drop);
      this.cell.rotation.set(this.cellRotX + 1.10 * drop, 0, -0.45 * drop);

      this.leftHand.position.set(
        this.lhHome.x - 0.010 * drop,
        this.lhHome.y - 0.085 * drop,
        this.lhHome.z + 0.020 * drop);
      this.leftHand.rotation.set(0.35 * drop, 0, -0.25 * drop);

      leverRot += 0.55 * (smooth(0.78, 0.88, t) - smooth(0.90, 0.99, t));

      if (t >= 1) {
        this.reloading = false;
        this.cell.position.copy(this.cellHome);
        this.cell.rotation.set(this.cellRotX, 0, 0);
        this.leftHand.position.copy(this.lhHome);
        this.leftHand.rotation.set(0, 0, 0);
      }
    }
    this.lever.rotation.x = clamp(leverRot, -0.1, 0.75);

    /* decay + glow */
    const dk = Math.exp(-dt * 13), dc = Math.exp(-dt * 10);
    this.leverKick *= dk; this.coilKick *= dc;
    if (this.leverKick < 0.001) this.leverKick = 0;
    if (this.coilKick < 0.001) this.coilKick = 0;
    this.heat = Math.max(0, this.heat - dt * 0.22);
    this._applyGlow();

    this.group.position.set(px, py, pz);
    this.group.rotation.set(rx, ry, rz);
  }
}
