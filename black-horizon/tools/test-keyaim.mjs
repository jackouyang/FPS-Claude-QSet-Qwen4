import { KeyAim } from '../src/keyaim.js';
const dt = 1 / 60, PI = Math.PI, T = (x, e) => Math.abs(x) < e;
let fails = 0;
function ok(n, c, g) { if (c) console.log('ok', n); else { console.log('FAIL', n, 'got', g); fails++; } }
function mkView(over = {}) { return { x: 0, y: 0, z: 0, yaw: 0, pitch: 0, aim: 0, sens: 1, ...over }; }
function apply(v, o) { v.yaw += o.yaw; v.pitch += o.pitch; }
const noKeys = { left: 0, right: 0, up: 0, down: 0, fire: 0 };
const vis = () => true;

// 1: left raises yaw, right lowers, up raises pitch, left+right=0
{
  const k = new KeyAim(), v = mkView();
  for (let i = 0; i < 60; i++) apply(v, k.update(dt, { ...noKeys, left: 1 }, v, [], vis));
  ok('1a', v.yaw > 0, v.yaw);
  v.yaw = 0; k.reset();
  for (let i = 0; i < 60; i++) apply(v, k.update(dt, { ...noKeys, right: 1 }, v, [], vis));
  ok('1b', v.yaw < 0, v.yaw);
  v.yaw = 0; v.pitch = 0; k.reset();
  for (let i = 0; i < 60; i++) apply(v, k.update(dt, { ...noKeys, up: 1 }, v, [], vis));
  ok('1c', v.pitch > 0, v.pitch);
  v.yaw = 0; k.reset();
  for (let i = 0; i < 60; i++) apply(v, k.update(dt, { ...noKeys, left: 1, right: 1 }, v, [], vis));
  ok('1d', T(v.yaw, 1e-9), v.yaw);
}
// 2: 0.1s < 0.12 rad; 1s in [1.8, 2.6]
{
  const k = new KeyAim(), v = mkView();
  for (let i = 0; i < 6; i++) apply(v, k.update(dt, { ...noKeys, left: 1 }, v, [], vis));
  ok('2a', v.yaw < 0.12, v.yaw);
  v.yaw = 0; k.reset();
  for (let i = 0; i < 60; i++) apply(v, k.update(dt, { ...noKeys, left: 1 }, v, [], vis));
  ok('2b', v.yaw >= 1.8 && v.yaw <= 2.6, v.yaw);
}
// 3: aim=1 turns ~0.4x of aim=0
{
  const k0 = new KeyAim(), v0 = mkView({ aim: 0 });
  for (let i = 0; i < 60; i++) apply(v0, k0.update(dt, { ...noKeys, left: 1 }, v0, [], vis));
  const k1 = new KeyAim(), v1 = mkView({ aim: 1 });
  for (let i = 0; i < 60; i++) apply(v1, k1.update(dt, { ...noKeys, left: 1 }, v1, [], vis));
  ok('3', Math.abs(v1.yaw / v0.yaw - 0.4) < 0.05, v1.yaw / v0.yaw);
}
// 4: target 20m, r=0.5, offset 0.08 rad yaw, fire held, converges <0.01, no sign change
{
  const k = new KeyAim(), v = mkView();
  const off = 0.08;
  const tx = 20 * Math.sin(off), tz = -20 * Math.cos(off);
  const tgts = [{ x: tx, y: 0, z: tz, r: 0.5, ref: 'T' }];
  let prev = -off, signOk = true;
  for (let i = 0; i < 60; i++) {
    const o = k.update(dt, { ...noKeys, fire: 1 }, v, tgts, vis);
    apply(v, o);
    const cur = Math.atan2(-tx, -tz) - v.yaw;
    if (cur * prev < 0) signOk = false;
    prev = cur;
  }
  const finalOff = Math.abs(Math.atan2(-tx, -tz) - v.yaw);
  ok('4', finalOff < 0.01 && signOk, finalOff);
}
// 5: target offset 0.5 rad: no pull
{
  const k = new KeyAim(), v = mkView();
  const off = 0.5, tx = 20 * Math.sin(off), tz = -20 * Math.cos(off);
  const tgts = [{ x: tx, y: 0, z: tz, r: 0.5, ref: 'T' }];
  const o = k.update(dt, { ...noKeys, fire: 1 }, v, tgts, vis);
  ok('5', T(o.yaw, 1e-9) && T(o.pitch, 1e-9), o.yaw);
}
// 6: visible returns false: no pull, target null
{
  const k = new KeyAim(), v = mkView();
  const tgts = [{ x: 0, y: 0, z: -20, r: 0.5, ref: 'T' }];
  const o = k.update(dt, { ...noKeys, fire: 1 }, v, tgts, () => false);
  ok('6', T(o.yaw, 1e-9) && o.target === null, o);
}
// 7: mouse() with no keys: no pull, visible never called
{
  const k = new KeyAim(), v = mkView();
  k.mouse();
  const tgts = [{ x: 0, y: 0, z: -20, r: 0.5, ref: 'T' }];
  let called = false;
  const o = k.update(dt, noKeys, v, tgts, () => { called = true; return true; });
  ok('7', T(o.yaw, 1e-9) && !called, { yaw: o.yaw, called });
}
// 8: centred on target, hold right 1s, leaves by >0.3 rad
{
  const k = new KeyAim(), v = mkView();
  const tgts = [{ x: 0, y: 0, z: -20, r: 0.5, ref: 'T' }];
  for (let i = 0; i < 60; i++) apply(v, k.update(dt, { ...noKeys, right: 1 }, v, tgts, vis));
  ok('8', Math.abs(v.yaw) > 0.3, v.yaw);
}
// 9: yaw wrap near 2*PI*3+0.05, target at (0,0,-20)
{
  const k = new KeyAim(), v = mkView({ yaw: 2 * PI * 3 + 0.05 });
  const tgts = [{ x: 0, y: 0, z: -20, r: 0.5, ref: 'T' }];
  for (let i = 0; i < 60; i++) apply(v, k.update(dt, { ...noKeys, fire: 1 }, v, tgts, vis));
  ok('9', v.yaw < 2 * PI * 3 + 0.05, v.yaw);
}
// 10: ten hidden targets: visible called at most 3 times
{
  const k = new KeyAim(), v = mkView();
  const tgts = Array.from({ length: 10 }, (_, i) => ({ x: i * 0.1, y: 0, z: -20, r: 0.5, ref: i }));
  let calls = 0;
  k.update(dt, { ...noKeys, fire: 1 }, v, tgts, () => { calls++; return false; });
  ok('10', calls <= 3, calls);
}
// 11: no key for over 3s: no pull
{
  const k = new KeyAim(), v = mkView();
  const tgts = [{ x: 0, y: 0, z: -20, r: 0.5, ref: 'T' }];
  for (let i = 0; i < 200; i++) k.update(dt, noKeys, v, tgts, vis);
  const o = k.update(dt, { ...noKeys, fire: 1 }, v, tgts, vis);
  // active should have decayed; fire sets active=3 so test without fire
  const k2 = new KeyAim();
  for (let i = 0; i < 200; i++) k2.update(dt, noKeys, v, tgts, vis);
  const o2 = k2.update(dt, noKeys, v, tgts, vis);
  ok('11', T(o2.yaw, 1e-9) && o2.target === null, o2);
}
process.exit(fails ? 1 : 0);
