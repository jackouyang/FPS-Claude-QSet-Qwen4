export class KeyAim {
  constructor() {
    this.out = { yaw: 0, pitch: 0, target: null };
    this.active = 0;
    this.hx = 0;
    this.hy = 0;
    this._lx = 0;
    this._ly = 0;
    this._cands = [];
  }

  mouse() {
    this.active = 0;
  }

  reset() {
    this.active = 0;
    this.hx = 0;
    this.hy = 0;
    this._lx = 0;
    this._ly = 0;
    this.out.yaw = 0;
    this.out.pitch = 0;
    this.out.target = null;
  }

  update(dt, keys, view, targets, visible) {
    if (dt > 0.05) dt = 0.05;

    const out = this.out;
    out.yaw = 0;
    out.pitch = 0;
    out.target = null;

    // --- Axis input ---
    const ax = (keys.left ? 1 : 0) - (keys.right ? 1 : 0);
    const ay = (keys.up ? 1 : 0) - (keys.down ? 1 : 0);

    // --- Hold time tracking ---
    this.hx = (ax !== 0 && ax === this._lx) ? this.hx + dt : 0;
    this.hy = (ay !== 0 && ay === this._ly) ? this.hy + dt : 0;
    this._lx = ax;
    this._ly = ay;

    // --- Assist timer ---
    const anyKey = keys.left || keys.right || keys.up || keys.down || keys.fire;
    if (anyKey) {
      this.active = 3;
    } else {
      this.active = Math.max(0, this.active - dt);
    }

    // --- Turning speed ---
    const sens = view.sens || 1;
    const aimFactor = 1 - 0.6 * view.aim;

    const tx = Math.min(this.hx / 0.45, 1);
    const sx = tx * tx * (3 - 2 * tx);
    const yawSpeed = (0.55 + (2.7 - 0.55) * sx) * sens * aimFactor;

    const ty = Math.min(this.hy / 0.45, 1);
    const sy = ty * ty * (3 - 2 * ty);
    const pitchSpeed = (0.4 + (1.5 - 0.4) * sy) * sens * aimFactor;

    let dyaw = ax * yawSpeed * dt;
    let dpitch = ay * pitchSpeed * dt;

    // --- Aim assist ---
    if (this.active > 0) {
      const vx = view.x, vy = view.y, vz = view.z;
      const yaw = view.yaw, pitch = view.pitch;
      const cosP = Math.cos(pitch);

      // Forward vector
      const fx = -Math.sin(yaw) * cosP;
      const fy = Math.sin(pitch);
      const fz = -Math.cos(yaw) * cosP;

      // Cone half-angle
      const cone = 0.10 + (0.07 - 0.10) * view.aim;

      // Gather candidates
      const cands = this._cands;
      let n = 0;

      for (let i = 0, len = targets.length; i < len; i++) {
        const t = targets[i];
        const dx = t.x - vx, dy = t.y - vy, dz = t.z - vz;
        const dist = Math.sqrt(dx * dx + dy * dy + dz * dz);
        if (dist < 1.5 || dist > 90) continue;

        const invD = 1 / dist;
        const dot = dx * fx + dy * fy + dz * fz;
        const ang = Math.acos(Math.max(-1, Math.min(1, dot * invD)));
        const angRad = Math.atan2(t.r, dist);
        const offset = ang - angRad;
        if (offset >= cone) continue;

        cands[n] = { t, offset, dx, dy, dz, dist };
        n++;
      }

      // Sort by angular offset (ascending)
      for (let i = 1; i < n; i++) {
        const tmp = cands[i];
        let j = i - 1;
        while (j >= 0 && cands[j].offset > tmp.offset) {
          cands[j + 1] = cands[j];
          j--;
        }
        cands[j + 1] = tmp;
      }

      // Find first visible target (at most 3 visibility checks)
      let best = null;
      const maxCheck = Math.min(n, 3);
      for (let i = 0; i < maxCheck; i++) {
        if (visible(cands[i].t)) {
          best = cands[i];
          break;
        }
      }

      if (best) {
        // Reduce turning speed when assist is active
        dyaw *= 0.6;
        dpitch *= 0.6;

        // Compute angular differences (target direction minus view direction)
        const invD = 1 / best.dist;
        const tdx = best.dx * invD;
        const tdy = best.dy * invD;
        const tdz = best.dz * invD;

        const tYaw = Math.atan2(-tdx, -tdz);
        let dYaw = tYaw - yaw;
        dYaw = dYaw - Math.round(dYaw / (2 * Math.PI)) * 2 * Math.PI;

        const cosTP = Math.sqrt(tdx * tdx + tdz * tdz);
        const tPitch = Math.atan2(tdy, cosTP);
        const dPitch = tPitch - pitch;

        // Pull factor
        const pull = 1 - Math.exp(-6 * dt);

        // Yaw pull (only if not turning away)
        let pullYaw = 0;
        if (ax === 0 || (ax > 0) === (dYaw > 0)) {
          pullYaw = dYaw * pull;
        }

        // Pitch pull (only if not turning away)
        let pullPitch = 0;
        if (ay === 0 || (ay > 0) === (dPitch > 0)) {
          pullPitch = dPitch * pull;
        }

        // Limit combined pull magnitude to 0.9 * dt
        const pullMag = Math.sqrt(pullYaw * pullYaw + pullPitch * pullPitch);
        const maxPull = 0.9 * dt;
        if (pullMag > maxPull) {
          const scale = maxPull / pullMag;
          pullYaw *= scale;
          pullPitch *= scale;
        }

        // Never overshoot the centre
        if (pullYaw !== 0 && (dYaw > 0) !== (pullYaw > 0) && Math.abs(pullYaw) > Math.abs(dYaw)) {
          pullYaw = dYaw;
        }
        if (pullPitch !== 0 && (dPitch > 0) !== (pullPitch > 0) && Math.abs(pullPitch) > Math.abs(dPitch)) {
          pullPitch = dPitch;
        }

        dyaw += pullYaw;
        dpitch += pullPitch;

        out.target = best.t.ref;
      }
    }

    out.yaw = dyaw;
    out.pitch = dpitch;
    return out;
  }
}
