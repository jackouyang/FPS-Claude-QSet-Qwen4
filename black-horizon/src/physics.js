export class World {
  constructor() { this.boxes = []; }

  add({ x, y, z, w, h, d, ry = 0, mat = 'concrete', solid = true }) {
    const c = Math.cos(ry), s = Math.sin(ry);
    const box = { x, y, z, w, h, d, ry, mat, solid, c, s, r: Math.hypot(w, d) / 2 };
    this.boxes.push(box);
    return box;
  }

  remove(box) {
    const i = this.boxes.indexOf(box);
    if (i >= 0) this.boxes.splice(i, 1);
  }

  ray(o, d, max) {
    let best = null, bestT = max;
    // Ground plane y=0
    if (d.y < -1e-6) {
      const t = -o.y / d.y;
      if (t >= 0 && t < bestT) {
        const hx = o.x + t * d.x, hz = o.z + t * d.z;
        if (hx >= -50 && hx <= 50 && hz >= -50 && hz <= 50) {
          bestT = t;
          best = { t, nx: 0, ny: 1, nz: 0, mat: 'ground', box: null };
        }
      }
    }
    for (let i = 0; i < this.boxes.length; i++) {
      const b = this.boxes[i];
      if (!b.solid) continue;
      // 2D early rejection: box centre distance to ray
      const dx = b.x - o.x, dz = b.z - o.z;
      const dd = d.x * d.x + d.z * d.z;
      if (dd > 1e-12) {
        const proj = (dx * d.x + dz * d.z) / dd;
        const along = proj * Math.sqrt(dd); if (along < -b.r || along - b.r > bestT) continue;
        const cx = dx - proj * d.x, cz = dz - proj * d.z;
        if (cx * cx + cz * cz > b.r * b.r) continue;
      } else if (dx * dx + dz * dz > b.r * b.r) continue;
      // Transform ray to box local space
      const ox = o.x - b.x, oy = o.y - b.y, oz = o.z - b.z;
      const lx = ox * b.c - oz * b.s, lz = ox * b.s + oz * b.c;
      const ldx = d.x * b.c - d.z * b.s, ldz = d.x * b.s + d.z * b.c;
      const ly = d.y;
      const hw = b.w * 0.5, hh = b.h * 0.5, hd = b.d * 0.5;
      // Slab test
      let tmin = -1e30, tmax = 1e30, axis = -1, sign = 1;
      // X slab
      if (Math.abs(ldx) > 1e-12) {
        let t1 = (-hw - lx) / ldx, t2 = (hw - lx) / ldx;
        let s = -1;
        if (t1 > t2) { const tmp = t1; t1 = t2; t2 = tmp; s = 1; }
        if (t1 > tmin) { tmin = t1; axis = 0; sign = s; }
        if (t2 < tmax) tmax = t2;
      } else if (lx < -hw || lx > hw) continue;
      // Y slab
      if (Math.abs(ly) > 1e-12) {
        let t1 = -oy / ly, t2 = (b.h - oy) / ly;
        let s = -1;
        if (t1 > t2) { const tmp = t1; t1 = t2; t2 = tmp; s = 1; }
        if (t1 > tmin) { tmin = t1; axis = 1; sign = s; }
        if (t2 < tmax) tmax = t2;
      } else if (oy < 0 || oy > b.h) continue;
      // Z slab
      if (Math.abs(ldz) > 1e-12) {
        let t1 = (-hd - lz) / ldz, t2 = (hd - lz) / ldz;
        let s = -1;
        if (t1 > t2) { const tmp = t1; t1 = t2; t2 = tmp; s = 1; }
        if (t1 > tmin) { tmin = t1; axis = 2; sign = s; }
        if (t2 < tmax) tmax = t2;
      } else if (lz < -hd || lz > hd) continue;
      if (tmax < Math.max(tmin, 0) || tmin >= bestT || tmin < 0) continue;
      // Rotate local normal back to world
      let nx = 0, ny = 0, nz = 0;
      if (axis === 0) { nx = sign * b.c; nz = -sign * b.s; }
      else if (axis === 1) ny = sign;
      else { nx = sign * b.s; nz = sign * b.c; }
      bestT = tmin;
      best = { t: tmin, nx, ny, nz, mat: b.mat, box: b };
    }
    return best;
  }

  floorAt(x, z, y, step = 0.45, radius = 0.2) {
    let best = 0;
    for (let i = 0; i < this.boxes.length; i++) {
      const b = this.boxes[i];
      if (!b.solid) continue;
      const top = b.y + b.h;
      if (top > y + step || top <= best) continue;
      const dx = x - b.x, dz = z - b.z;
      const lx = dx * b.c + dz * b.s;
      const lz = -dx * b.s + dz * b.c;
      if (Math.abs(lx) <= b.w * 0.5 + radius && Math.abs(lz) <= b.d * 0.5 + radius) {
        best = top;
      }
    }
    return best;
  }

  ceilAt(x, z, y) {
    let best = Infinity;
    for (let i = 0; i < this.boxes.length; i++) {
      const b = this.boxes[i];
      if (!b.solid || b.y < y) continue;
      if (b.y >= best) continue;
      const dx = x - b.x, dz = z - b.z;
      const lx = dx * b.c + dz * b.s;
      const lz = -dx * b.s + dz * b.c;
      if (Math.abs(lx) <= b.w * 0.5 && Math.abs(lz) <= b.d * 0.5) {
        best = b.y;
      }
    }
    return best;
  }

  // true if the body centre is inside a solid wall
  inside(p, height, step = 0.45) {
    for (const b of this.boxes) { if (!b.solid || b.y >= p.y + height || b.y + b.h <= p.y + step) continue;
      const X = p.x - b.x, Z = p.z - b.z; if (Math.abs(X * b.c - Z * b.s) < b.w / 2 && Math.abs(X * b.s + Z * b.c) < b.d / 2) return true; }
    return false;
  }
  // slide, then undo the move if overlapping boxes squeezed the body into or through a wall
  move(p, ox, oz, radius, height, step = 0.45) {
    const hit = this.slide(p, radius, height, step), L = Math.hypot(p.x - ox, p.z - oz); if (L < 1e-5) return hit;
    const o = this._o ||= { x: 0, y: 0, z: 0 }, d = this._d ||= { x: 0, y: 0, z: 0 }; o.x = ox; o.y = p.y + step + .1; o.z = oz; d.x = (p.x - ox) / L; d.z = (p.z - oz) / L;
    let bad = this.inside(p, height, step); if (!bad) { const a = this.ray(o, d, L); bad = !!(a && a.box); if (!bad) { o.y = p.y + height * .7; const b = this.ray(o, d, L); bad = !!(b && b.box); } }
    if (bad) { p.x = ox; p.z = oz; } return hit || bad;
  }

  slide(p, radius, height, step = 0.45) {
    let moved = false;
    for (let iter = 0; iter < 6; iter++) {
      let any = false;
      for (let i = 0; i < this.boxes.length; i++) {
        const b = this.boxes[i];
        if (!b.solid) continue;
        if (b.y >= p.y + height || b.y + b.h <= p.y + step) continue;
        const dx = p.x - b.x, dz = p.z - b.z;
        const lx = dx * b.c + dz * b.s;
        const lz = -dx * b.s + dz * b.c;
        const hw = b.w * 0.5 + radius, hd = b.d * 0.5 + radius;
        if (Math.abs(lx) >= hw || Math.abs(lz) >= hd) continue;
        // Push out nearest side
        const dxp = hw - Math.abs(lx), dzp = hd - Math.abs(lz);
        let nlx, nlz;
        if (dxp < dzp) {
          nlx = lx > 0 ? hw : -hw;
          nlz = lz;
        } else {
          nlx = lx;
          nlz = lz > 0 ? hd : -hd;
        }
        p.x = b.x + nlx * b.c + nlz * b.s;
        p.z = b.z - nlx * b.s + nlz * b.c;
        any = true;
        moved = true;
      }
      if (!any) break;
    }
    return moved;
  }
}

export class Flow {
  constructor(world, half) {
    this.half = half;
    this.n = half * 2;
    this.blocked = new Uint8Array(this.n * this.n);
    this.dist = new Int16Array(this.n * this.n);
    this.queue = new Int32Array(this.n * this.n);
    // Build blocked grid
    for (let iz = 0; iz < this.n; iz++) {
      for (let ix = 0; ix < this.n; ix++) {
        const wx = ix - half + 0.5, wz = iz - half + 0.5;
        if (ix === 0 || ix === this.n - 1 || iz === 0 || iz === this.n - 1) {
          this.blocked[iz * this.n + ix] = 1;
          continue;
        }
        for (let i = 0; i < world.boxes.length; i++) {
          const b = world.boxes[i];
          if (!b.solid || b.y >= 1.2 || b.y + b.h <= 0.5) continue;
          const dx = wx - b.x, dz = wz - b.z;
          const lx = dx * b.c + dz * b.s;
          const lz = -dx * b.s + dz * b.c;
          if (Math.abs(lx) <= b.w * 0.5 + 0.55 && Math.abs(lz) <= b.d * 0.5 + 0.55) {
            this.blocked[iz * this.n + ix] = 1;
            break;
          }
        }
      }
    }
    this.dist.fill(-1);
  }

  update(tx, tz) {
    const n = this.n, half = this.half;
    let ix = Math.round(tx + half - 0.5);
    let iz = Math.round(tz + half - 0.5);
    ix = Math.max(0, Math.min(n - 1, ix));
    iz = Math.max(0, Math.min(n - 1, iz));
    // If target blocked, find nearest free cell
    if (this.blocked[iz * n + ix]) {
      let found = false;
      for (let r = 1; r < n && !found; r++) {
        for (let dz = -r; dz <= r && !found; dz++) {
          for (let dx = -r; dx <= r && !found; dx++) {
            if (Math.abs(dx) !== r && Math.abs(dz) !== r) continue;
            const nx = ix + dx, nz = iz + dz;
            if (nx < 0 || nx >= n || nz < 0 || nz >= n) continue;
            if (!this.blocked[nz * n + nx]) { ix = nx; iz = nz; found = true; }
          }
        }
      }
      if (!found) return;
    }
    this.dist.fill(-1);
    let head = 0, tail = 0;
    const start = iz * n + ix;
    this.dist[start] = 0;
    this.queue[tail++] = start;
    while (head < tail) {
      const idx = this.queue[head++];
      const cx = idx % n, cz = (idx - cx) / n;
      const cd = this.dist[idx];
      for (let di = 0; di < 8; di++) {
        const dx = Flow.DX[di], dz = Flow.DZ[di];
        const nx = cx + dx, nz = cz + dz;
        if (nx < 0 || nx >= n || nz < 0 || nz >= n) continue;
        const ni = nz * n + nx;
        if (this.blocked[ni] || this.dist[ni] >= 0) continue;
        // No corner cutting for diagonal moves
        if (di >= 4) {
          if (this.blocked[cz * n + cx + dx] || this.blocked[(cz + dz) * n + cx]) continue;
        }
        this.dist[ni] = cd + 1;
        this.queue[tail++] = ni;
      }
    }
  }

  dir(x, z, out) {
    const n = this.n, half = this.half;
    const cx = Math.round(x + half - 0.5);
    const cz = Math.round(z + half - 0.5);
    if (cx < 0 || cx >= n || cz < 0 || cz >= n) { out.x = 0; out.z = 0; return -1; }
    const ci = cz * n + cx;
    const cd = this.dist[ci];
    if (cd < 0) { out.x = 0; out.z = 0; return -1; }
    if (cd === 0) { out.x = 0; out.z = 0; return 0; }
    let bestD = cd, bx = 0, bz = 0;
    for (let di = 0; di < 8; di++) {
      const dx = Flow.DX[di], dz = Flow.DZ[di];
      const nx = cx + dx, nz = cz + dz;
      if (nx < 0 || nx >= n || nz < 0 || nz >= n) continue;
      const ni = nz * n + nx;
      if (this.dist[ni] < 0 || this.dist[ni] >= bestD) continue;
      if (di >= 4) {
        if (this.blocked[cz * n + cx + dx] || this.blocked[(cz + dz) * n + cx]) continue;
      }
      bestD = this.dist[ni];
      bx = dx; bz = dz;
    }
    if (bx === 0 && bz === 0) { out.x = 0; out.z = 0; return cd; }
    const len = Math.sqrt(bx * bx + bz * bz);
    out.x = bx / len;
    out.z = bz / len;
    return cd;
  }

  free(x, z) {
    const n = this.n, half = this.half;
    const ix = Math.round(x + half - 0.5);
    const iz = Math.round(z + half - 0.5);
    if (ix < 0 || ix >= n || iz < 0 || iz >= n) return false;
    const idx = iz * n + ix;
    return !this.blocked[idx] && this.dist[idx] >= 0;
  }
}

Flow.DX = [1, -1, 0, 0, 1, 1, -1, -1];
Flow.DZ = [0, 0, 1, -1, 1, -1, 1, -1];
