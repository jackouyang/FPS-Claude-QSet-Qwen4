import * as THREE from 'three';
import { SUN, makeGround, puddleAt } from './common.js';
import { Pipeline, QUALITY } from './pipeline.js';
import { FX } from './fx.js';
import { Sky } from './sky.js';
import { createMaterials } from './textures.js';
import { World, Flow } from './physics.js';
import { buildLevel } from './level.js';
import { Weapon } from './weapon.js';
import { Enemies } from './enemies.js';
import { Audio3D } from './audio.js';
import { AimHint, keyTable } from './hints.js';
import { KeyAim } from './keyaim.js';
import { T, put, scan, langSwitch } from './i18n.js';

const $ = id => document.getElementById(id), B = document.body.classList, V3 = THREE.Vector3;
const clamp = THREE.MathUtils.clamp, damp = THREE.MathUtils.damp, lerp = THREE.MathUtils.lerp;
const next = () => new Promise(r => setTimeout(r, 0));
const MAG = 36, RATE = .112, EYE = 1.68;
const WAVES = [
  { t: '清除巡逻无人机', e: { drone: 4 }, relay: 0 },
  { t: '击退机械步行者', e: { drone: 3, strider: 3 }, relay: 1 },
  { t: '守住工业区', e: { drone: 5, strider: 4 }, relay: 2 },
  { t: '摧毁重型单位', e: { drone: 4, strider: 4, brute: 1 } },
  { t: '最后防线', e: { drone: 7, strider: 5, brute: 2 } }];
const NAME = { drone: '黄蜂无人机', strider: '步行者', brute: '重型步行者' }, PTS = { drone: 100, strider: 200, brute: 750 };

const renderer = new THREE.WebGLRenderer({ canvas: $('gl'), antialias: false, powerPreference: 'high-performance', stencil: false });
renderer.shadowMap.enabled = true; renderer.shadowMap.type = THREE.PCFSoftShadowMap; renderer.info.autoReset = false;
const scene = new THREE.Scene(), camera = new THREE.PerspectiveCamera(76, innerWidth / innerHeight, .035, 520); camera.rotation.order = 'YXZ'; scene.add(camera);
const sun = new THREE.DirectionalLight(0xffa566, 8); sun.castShadow = true; sun.shadow.bias = -.0005; sun.shadow.normalBias = .035;
Object.assign(sun.shadow.camera, { left: -46, right: 46, top: 46, bottom: -46, near: 1, far: 190 }); scene.add(sun, sun.target, new THREE.HemisphereLight(0x8fa6c4, 0x2a221c, .8));

const audio = new Audio3D(), world = new World();
const keyAim = new KeyAim(), foes = [], look = {}, turn = {}, eyeP = new V3(), los = new V3(), trigger = () => !!(btn[0] || key.Enter || key.NumpadEnter);
// difficulty 0..4: enemy speed, time between shots, bullet damage, chance and length of a drone's dodge
const DIFF = [['新手', .5, 2, .4, .15, .8], ['简单', .72, 1.45, .65, .5, .9], ['普通', 1, 1, 1, 1, 1], ['较难', 1.12, .85, 1.15, 1, 1.15], ['困难', 1.25, .75, 1.3, 1, 1.3]];
function setDiff(i) { i = clamp(Math.round(+i), 0, 4); if (isNaN(i)) i = 2; const [n, speed, cool, dmg, evade, evadeT] = DIFF[i]; Object.assign(enemies.diff, { speed, cool, dmg, evade, evadeT }); G.diff = i; $('diff').value = i; put($('diffV'), n); try { localStorage.setItem('bh-diff', i); } catch { } }
const A = { latch: false, t: 0, off: false }, unaim = () => { A.latch = false; };
const hint = new AimHint($('hud')); keyTable($('startKeys')); keyTable($('pauseKeys')); langSwitch($('start')); langSwitch($('pause')); scan(document.body);
const P = { p: new V3(), v: new V3(), yaw: 0, pitch: 0, ground: true, eye: EYE, hp: 100, sh: 100, shT: 0, ammo: MAG, heat: 0, cool: 0, reload: 0, aim: 0, run: 0, crouch: 0, bob: 0, land: 0, landV: 0, step: 0, rx: 0, ry: 0, tx: 0, ty: 0, roll: 0, dead: false, lx: 0, ly: 0, fovK: 0 };
const G = { mode: 'menu', time: 0, wave: -1, phase: 'idle', t: 0, score: 0, kills: 0, shots: 0, hits: 0, queue: [], hold: 0, sens: 1, shake: .7, stage: 0 };
const key = {}, btn = {}, ePlayer = { pos: new V3(), vel: P.v, height: EYE, dead: false };
const o = new V3(), d = new V3(), hitP = new V3(), hitN = new V3(), mz = new V3(), tmp = new V3(), fwd = new V3(), right = new V3(), UP = new V3(0, 1, 0);
let pipe, fx, sky, ground, mats, level, weapon, enemies, flow, cores = [], flowT = 0, steamT = 0, colT = 0, banT = 0, hitT = 0;

const say = (t, s = 2.6, ...a) => { $('banner').classList.remove('tip'); put($('banner'), t, ...a); $('banner').classList.add('on'); banT = s; };
const obj = (t, s = '', ...a) => { put($('objTitle'), t, ...a); put($('objSub'), s); };
const mark = document.createElement('div'); mark.style.cssText = 'position:absolute;left:0;top:0;opacity:0;font-size:14px;font-weight:600;letter-spacing:.12em;color:#ffb347;text-align:center;white-space:nowrap;transition:opacity .3s;text-shadow:0 0 6px #000,0 0 2px #000'; mark.innerHTML = '<i style="display:block;width:16px;height:16px;border:2px solid #ffb347;background:rgba(255,179,71,.25);transform:rotate(45deg);margin:0 auto 10px;box-shadow:0 0 10px #ffb347"></i><span></span>';

// ---- energy cores: the destructible devices that trigger the big explosion
function makeCoreParts() {
  const steel = mats.steelDark.clone(), yel = mats.paintYellow; steel.vertexColors = false; const glow = new THREE.MeshStandardMaterial({ color: 0x080402, emissive: 0xff7a22, emissiveIntensity: 5, roughness: .3 });
  const y = yel.clone(); y.vertexColors = false; const pr = [[.0, 0], [.36, 0], [.38, .03], [.38, .13], [.33, .17], [.3, .2]].map(a => new THREE.Vector2(...a));
  const cap = new THREE.LatheGeometry(pr, 28), tube = new THREE.CylinderGeometry(.2, .2, .74, 24, 1), ring = new THREE.TorusGeometry(.29, .022, 8, 32), bar = new THREE.CylinderGeometry(.022, .022, .8, 8), glass = new THREE.CylinderGeometry(.275, .275, .74, 28, 1, true), hnd = new THREE.TorusGeometry(.12, .016, 8, 18, Math.PI);
  return () => { const g = new THREE.Group(), add = (a, m, x = 0, Y = 0, z = 0, rx = 0) => { const q = new THREE.Mesh(a, m); q.position.set(x, Y, z); q.rotation.x = rx; q.castShadow = m !== glow && m !== mats.glass; q.receiveShadow = true; g.add(q); return q; };
    add(cap, y, 0, -.56); add(cap, y, 0, .56, 0, Math.PI); const gm = glow.clone(); add(tube, gm); add(glass, mats.glass); for (let i = 0; i < 3; i++) add(ring, steel, 0, -.22 + i * .22, 0, Math.PI / 2); for (let i = 0; i < 6; i++) add(bar, steel, Math.cos(i * 1.047) * .31, 0, Math.sin(i * 1.047) * .31); add(hnd, steel, 0, .56); return { g, gm }; };
}
function spawnCores() { for (const c of cores) if (!c.live) { c.live = true; c.hp = 40; c.fuse = -1; c.g.visible = true; c.box = world.add({ x: c.p.x, z: c.p.z, y: c.p.y - .56, w: .72, h: 1.12, d: .72, mat: 'metal' }); c.box.core = c; } }
function blowCore(c) {
  if (!c.live) return; c.live = false; c.g.visible = false; world.remove(c.box); fx.explosion(c.p, 1); enemies.blast(c.p, 8, 240); hurtRadius(c.p, 7.5, 85);
  for (const k of cores) if (k.live && k.fuse < 0 && k.p.distanceTo(c.p) < 7) k.fuse = .12 + Math.random() * .3;
}
// cars and storage tanks: several hits set them off, the body hops, then burns
const booms = [], hops = [], wrecks = () => new Set(world.boxes.map(b => b.wreck).filter(Boolean));
const later = (t, p, s, w) => booms.push({ t, p: p.clone(), s, w });
function blowWreck(k) {
  if (!k.live) return; k.live = false; const p = new V3(k.x, k.y, k.z); fx.explosion(p, k.size, 1); later(.35, tmp.set(k.x + .8, k.y + .4, k.z - .6), .6, .5); later(.9, tmp.set(k.x - .6, k.y + .8, k.z + .7), .8, .7); G.score += 50; hitmark(true);
  enemies.blast(p, 8, 200); hurtRadius(p, 7, 60); for (const c of cores) if (c.live && c.fuse < 0 && c.p.distanceTo(p) < 7) c.fuse = .15 + Math.random() * .3;
  for (let i = 0; i < 4; i++) fx.late.push({ fire: new V3(k.x + (Math.random() - .5) * 1.6, k.y + .5, k.z + (Math.random() - .5) * 1.6), t: 18 + Math.random() * 10, e: 0 });
  if (k.group) hops.push({ g: k.group, y: 0, v: 4.6, r: 0, w: (Math.random() - .5) * 1.4 });
}
function wreckTick(dt) {
  for (let i = booms.length; i--;) { const b = booms[i]; if ((b.t -= dt) < 0) { booms.splice(i, 1); fx.explosion(b.p, b.s, b.w); } }
  for (let i = hops.length; i--;) { const h = hops[i]; h.v -= 11 * dt; h.y += h.v * dt; if (h.y <= 0) { h.y = 0; if (Math.abs(h.v) < 1.5) { h.v = 0; h.w = 0; hops.splice(i, 1); } else { h.v *= -.28; h.w *= -.4; fx.trauma = Math.max(fx.trauma, .25); } } h.r += h.w * dt; h.g.position.y = h.y; h.g.rotation.z = h.y > 0 ? h.r : h.r * .25; }
}
function hurtRadius(p, r, dmg) { const q = ePlayer.pos.distanceTo(p); if (q < r) { const k = 1 - q / r; tmp.subVectors(ePlayer.pos, p).setY(.35).normalize(); P.v.addScaledVector(tmp, 9 * k); hurt(dmg * k * k + 4, p); } }

function hurt(a, from) {
  if (P.dead || G.mode !== 'play') return; P.shT = 4; const s = Math.min(P.sh, a); P.sh -= s; if (s > 0 && P.sh <= 0) audio.shieldDown(); P.hp -= a - s; audio.hurt(); fx.trauma = Math.min(1, fx.trauma + .12 + a * .006); P.tx += (Math.random() - .5) * .05;
  if (from) { const e = document.createElement('div'); e.className = 'arc'; const an = Math.atan2(from.x - ePlayer.pos.x, from.z - ePlayer.pos.z) - P.yaw; e.style.transform = `rotate(${-(an + Math.PI) * 180 / Math.PI}deg)`; $('dmg').append(e); setTimeout(() => e.remove(), 1000); }
  if (P.hp <= 0) { P.hp = 0; P.dead = true; fx.trauma = 1; setTimeout(() => G.mode === 'play' && finish(false), 1500); }
}
function onKill(type, pos) {
  G.kills++; G.score += PTS[type] * (1 + G.wave * .15) | 0; audio.kill(); hitmark(true); const e = document.createElement('div'); e.className = 'k'; e.textContent = `${T(NAME[type])}  +${PTS[type]}`; $('feed').append(e); setTimeout(() => e.remove(), 3000);
  if (type !== 'drone') hurtRadius(pos, 3.5, 22);
  if (type === 'brute') { later(.3, tmp.set(pos.x + .9, pos.y + 1.2, pos.z - .5), .7, .6); later(.75, tmp.set(pos.x - .7, pos.y + .8, pos.z + .8), 1.1, 1); }
}
function hitmark(kill) { const h = $('hitm'); h.classList.remove('on', 'kill'); void h.offsetWidth; h.classList.add('on'); if (kill) h.classList.add('kill'); hitT = .2; }

function fire() {
  P.cool = RATE; P.ammo--; G.shots++; P.heat = Math.min(1, P.heat + .085); weapon.fire(); audio.shot();
  camera.getWorldPosition(o); const sp = lerp(.011 + P.heat * .014 + Math.min(1, Math.hypot(P.v.x, P.v.z) / 7) * .014, .0012 + P.heat * .002, P.aim) * (P.crouch > .5 ? .7 : 1);
  d.set((Math.random() - .5) * 2 * sp, (Math.random() - .5) * 2 * sp, -1).applyQuaternion(camera.quaternion).normalize();
  const w = world.ray(o, d, 200), e = enemies.ray(o, d, w ? w.t : 200), t = e ? e.t : w ? w.t : 200; hitP.copy(o).addScaledVector(d, t);
  weapon.muzzle.getWorldPosition(mz); tmp.subVectors(hitP, mz).normalize(); fx.muzzle(mz, tmp); fx.bolt(mz, hitP); enemies.noise(o, 38);
  if (e) { G.hits++; const n = enemies.alive; hitN.copy(d).negate(); fx.sparks(hitP, hitN, e.weak ? 26 : 14, 1); fx.light(hitP, 0xffb060, 14, .08); audio.impact('metal', hitP); enemies.damage(e.enemy, 22 * (e.weak ? 2.5 : 1), hitP, d); if (enemies.alive === n) { hitmark(false); audio.hitmark(); } }
  else if (w) { hitN.set(w.nx, w.ny, w.nz); const c = w.box?.core, k = w.box?.wreck; fx.impact(w.mat, hitP, hitN); if (k?.live) { k.hp -= 22; hitmark(false); if (k.hp <= 0) blowWreck(k); } if (c) { c.hp -= 22; hitmark(false); fx.arc(hitP); if (c.hp <= 0) blowCore(c); } }
  // camera recoil: quick kick toward a target that recovers, slightly different every shot
  const k = lerp(1, .6, P.aim); P.ty += (.0125 + Math.random() * .006) * k; P.tx += (Math.random() - .47) * .009 * k; P.roll += (Math.random() - .5) * .012 * k; P.fovK = 1; fx.trauma = Math.max(fx.trauma, .13);
}
function reload() { if (P.reload > 0 || P.ammo === MAG || P.dead) return; P.reload = 1.75; weapon.startReload(1.75); audio.reload(0); P.rs = 0; $('reload').classList.add('on'); }

const seesFoe = t => { los.set(t.x - eyeP.x, t.y - eyeP.y, t.z - eyeP.z); const n = los.length(), w = world.ray(eyeP, los.divideScalar(n), n); return !w || w.t > n - t.r; };
// arrow keys turn the view; gentle aim assist while the keyboard is in use
function keyLook(dt) {
  turn.left = !!key.ArrowLeft; turn.right = !!key.ArrowRight; turn.up = !!key.ArrowUp; turn.down = !!key.ArrowDown; turn.fire = !!(key.Enter || key.NumpadEnter);
  camera.getWorldPosition(eyeP); look.x = eyeP.x; look.y = eyeP.y; look.z = eyeP.z; look.yaw = P.yaw; look.pitch = P.pitch; look.aim = P.aim; look.sens = G.sens;
  let n = 0; for (const e of enemies.list) if (!e.dead) { const t = foes[n] || (foes[n] = {}); n++; t.x = e.pos.x; t.y = e.pos.y + e.sphereY; t.z = e.pos.z; t.r = e.sphereR; t.ref = e; } foes.length = n;
  const r = keyAim.update(dt, turn, look, foes, seesFoe); P.yaw += r.yaw; P.pitch = clamp(P.pitch + r.pitch, -1.5, 1.5); P.lx -= r.yaw; P.ly -= r.pitch;
}
function player(dt) {
  if (!P.dead) keyLook(dt);
  const c = k => key[k] ? 1 : 0; let f = c('KeyW') - c('KeyS'), s = c('KeyD') - c('KeyA'); if (P.dead) f = s = 0; const l = Math.hypot(f, s) || 1; f /= l; s /= l;
  const low = (key.ControlLeft || key.KeyC) && !P.dead, head = world.ceilAt(P.p.x, P.p.z, P.p.y + .9) - P.p.y; P.crouch = damp(P.crouch, low || head < 1.75 ? 1 : 0, 11, dt);
  const aim = (btn[2] || A.latch) && P.reload <= 0 && !P.dead; P.aim = damp(P.aim, aim ? 1 : 0, 13, dt); if (P.aim > .9) hint.done(); else if (!P.dead) hint.show(); const run = key.ShiftLeft && f > .3 && !aim && P.crouch < .4 && !trigger() && P.reload <= 0; P.run = damp(P.run, run ? 1 : 0, 9, dt);
  const sp = lerp(lerp(4.3, 7.1, P.run), 2.1, P.crouch) * lerp(1, .62, P.aim), sy = Math.sin(P.yaw), cy = Math.cos(P.yaw), tx = (-sy * f + cy * s) * sp, tz = (-cy * f - sy * s) * sp;
  const ac = P.ground ? (f || s ? 11 : 9) : 2.2; P.v.x = damp(P.v.x, tx, ac, dt); P.v.z = damp(P.v.z, tz, ac, dt);
  if (key.Space && P.ground && !P.dead && P.crouch < .6) { P.v.y = 5.5; P.ground = false; key.Space = false; P.landV += .6; }
  P.v.y -= 15.5 * dt; const n = Math.ceil(Math.hypot(P.v.x, P.v.z) * dt / .2) || 1, h = lerp(1.8, 1.2, P.crouch); for (let i = 0; i < n; i++) { const ox = P.p.x, oz = P.p.z; P.p.x += P.v.x * dt / n; P.p.z += P.v.z * dt / n; if (world.move(P.p, ox, oz, .34, h)) { const k = n / dt; P.v.x = clamp((P.p.x - ox) * k, -9, 9); P.v.z = clamp((P.p.z - oz) * k, -9, 9); } }
  P.p.x = clamp(P.p.x, -49, 49); P.p.z = clamp(P.p.z, -49, 49); const oy = P.p.y; P.p.y += P.v.y * dt; if (P.v.y > 0) { const ce = world.ceilAt(P.p.x, P.p.z, oy + h - .1); if (P.p.y + h > ce) { P.p.y = ce - h; P.v.y = 0; } }
  const fl = world.floorAt(P.p.x, P.p.z, oy, P.ground ? .46 : .2), was = P.ground;
  if (P.p.y <= fl || (was && P.v.y <= 0 && P.p.y - fl < .34)) { if (!was && P.v.y < -3) { P.landV -= Math.min(3.4, -P.v.y * .3); audio.land(); fx.trauma = Math.max(fx.trauma, Math.min(.3, -P.v.y * .02)); if (P.v.y < -12) hurt((-P.v.y - 12) * 7); } if (fl > P.p.y + .04 || fl < P.p.y - .04) P.land += clamp(P.p.y - fl, -.45, .45); P.p.y = fl; P.v.y = 0; P.ground = true; } else P.ground = false;
  const v = Math.hypot(P.v.x, P.v.z), mv = P.ground ? clamp(v / 4.3, 0, 1.6) : 0; P.bob += dt * lerp(8.2, 11.8, P.run) * Math.min(1, mv) * lerp(1, .8, P.crouch);
  const st = Math.floor(P.bob / Math.PI); if (st !== P.step && mv > .25) { P.step = st; const wet = P.p.y < .05 && puddleAt(P.p.x, P.p.z); audio.step(wet ? 'water' : P.p.y > .5 ? 'metal' : 'concrete', P.run > .5); if (wet) ground.ripple(P.p.x - cy * .15 * (st % 2 ? 1 : -1), P.p.z, .45); }
  P.landV += (-P.land * 170 - P.landV * 21) * dt; P.land += P.landV * dt;
  // recoil target + recovery
  P.rx = damp(P.rx, P.tx, 34, dt); P.ry = damp(P.ry, P.ty, 34, dt); P.tx = damp(P.tx, 0, 7, dt); P.ty = damp(P.ty, 0, trigger() ? 3.6 : 8, dt); P.roll = damp(P.roll, 0, 10, dt); P.fovK = damp(P.fovK, 0, 18, dt);
  P.eye = P.dead ? damp(P.eye, .35, 4, dt) : lerp(EYE, 1.05, P.crouch); const b = mv * lerp(1, .25, P.aim) * .75, T = G.time;
  camera.position.set(P.p.x, P.p.y + P.eye + P.land + Math.sin(P.bob * 2) * .02 * b * (1 + P.run * .8) + Math.sin(T * 1.6) * .004, P.p.z); camera.position.x += cy * Math.sin(P.bob) * .018 * b; camera.position.z -= sy * Math.sin(P.bob) * .018 * b;
  const q = fx.trauma * fx.trauma * G.shake, N = (a, z) => Math.sin(T * a + z) * .6 + Math.sin(T * a * 1.73 + z * 2.1) * .4;
  camera.rotation.set(clamp(P.pitch + P.ry, -1.54, 1.54) + N(31, 1) * .05 * q + Math.sin(P.bob * 2 + .6) * .0022 * b, P.yaw + P.rx + N(27, 4) * .045 * q, P.roll + N(23, 8) * .06 * q - s * .011 * Math.min(1, v / 4) + Math.sin(P.bob) * .0025 * b + (P.dead ? .5 : 0));
  const fov = lerp(lerp(76, 83, P.run), 50, P.aim) + P.fovK * .8 + fx.kick * 2.5 * G.shake; if (Math.abs(fov - camera.fov) > .01) { camera.fov = damp(camera.fov, fov, 14, dt); camera.updateProjectionMatrix(); }
  P.cool -= dt; P.heat = Math.max(0, P.heat - dt * .75);
  if (P.reload > 0) { P.reload -= dt; if (P.rs === 0 && P.reload < 1.2) { P.rs = 1; audio.reload(1); } if (P.rs === 1 && P.reload < .32) { P.rs = 2; audio.reload(2); } if (P.reload <= 0) { P.ammo = MAG; $('reload').classList.remove('on'); } }
  else if (trigger() && P.cool <= 0 && !P.dead) { if (P.ammo > 0) fire(); else { audio.empty(); P.cool = .3; reload(); } }
  P.shT -= dt; if (P.shT <= 0 && !P.dead) P.sh = Math.min(100, P.sh + 24 * dt);
  weapon.setAmmo(P.ammo, MAG); weapon.setHeat(P.heat); weapon.group.visible = !P.dead;
  weapon.update(dt, { speed: Math.min(1, mv), run: P.run, aim: P.aim, crouch: P.crouch, air: !P.ground, lookX: P.lx, lookY: P.ly, bobPhase: P.bob, time: T, landKick: P.land }); P.lx = P.ly = 0;
  camera.updateMatrixWorld(true); camera.getWorldPosition(ePlayer.pos); ePlayer.height = P.eye; ePlayer.dead = P.dead;
}

function relaySay(r) { say(r === 1 ? '前往中继 {0}：从装卸台北端的台阶上去，进门后在中继旁站 5 秒' : '前往中继 {0}，在旁边站 5 秒', 4.5, 'ABC'[r]); $('banner').classList.add('tip'); }
function startWave(i) { G.wave = i; G.phase = 'fight'; G.t = 0; const w = WAVES[i]; G.queue = Object.entries(w.e).flatMap(([t, n]) => Array(n).fill(t)).sort(() => Math.random() - .5); G.total = G.queue.length; obj(w.t, '搜索并摧毁敌对机械'); say('第 {0} 波  {1}', 2.6, i + 1, w.t); put($('wave'), '波次 {0} / {1}', i + 1, WAVES.length); spawnCores(); audio.ui(); }
function rules(dt) {
  G.t += dt; const L = level.relays; mark.style.opacity = 0;
  if (G.phase === 'fight') {
    if (G.queue.length && G.t > 1.2 && enemies.alive < 9) { G.t = .55; const t = G.queue.pop(), a = t === 'drone' ? level.droneSpawns : level.enemySpawns; let b = a[0], bs = -1; for (let i = 0; i < 4; i++) { const c = a[Math.random() * a.length | 0], q = Math.hypot(c.x - P.p.x, c.z - P.p.z), s = q < 16 ? q * .1 : 20 + Math.random() * 30 - q * .25; if (s > bs) { bs = s; b = c; } } enemies.spawn(t, b.x + Math.random() * 2 - 1, b.z + Math.random() * 2 - 1); }
    const left = G.queue.length + enemies.alive; put($('objSub'), '剩余敌对单位 {0}', left); $('progBar').style.transform = `scaleX(${1 - left / G.total})`;
    if (!left) { const r = WAVES[G.wave].relay; P.hp = Math.min(100, P.hp + 35); G.score += 250; if (r !== undefined) { G.phase = 'relay'; G.hold = 0; G.nag = 20; G.relayT = 0; L[r].setState(1); obj('重启能源中继 {0}', '靠近中继并保持同步', 'ABC'[r]); say('区域已清空'); setTimeout(() => G.phase === 'relay' && relaySay(r), 2600); } else if (G.wave === WAVES.length - 1) { G.phase = 'won'; say('地平线已恢复', 4); setTimeout(() => G.mode === 'play' && finish(true), 3200); } else { G.phase = 'rest'; G.t = 0; obj('准备迎战', '下一波正在接近'); say('区域已清空'); } }
  } else if (G.phase === 'relay') {
    const r = WAVES[G.wave].relay, R = L[r], q = Math.hypot(R.pos.x - P.p.x, R.pos.z - P.p.z), on = q < 4.2; G.hold = clamp(G.hold + (on ? dt / 5 : -dt / 8), 0, 1); $('progBar').style.transform = `scaleX(${G.hold})`; on ? put($('objSub'), '正在同步 {0}%', G.hold * 100 | 0) : r === 1 && q > 6 ? put($('objSub'), '距离 {0} 米 · 从装卸台北端的台阶上去', q | 0) : put($('objSub'), '距离 {0} 米', q | 0);
    if (on || q < 8) G.nag = 20; else if ((G.nag -= dt) <= 0) { G.nag = 20; relaySay(r); }
    // marker: on screen over the relay; when it is off screen or behind, pinned to the nearest edge with an arrow
    tmp.copy(R.pos).setY(R.pos.y + 1.2).project(camera); let mx = tmp.x, my = tmp.y; const back = tmp.z >= 1; if (back) { mx = -mx; my = -my; } const out = back || Math.abs(mx) > .92 || Math.abs(my) > .85;
    if (out) { const k = 1 / Math.max(Math.abs(mx) / .92, Math.abs(my) / .85, 1e-3); mx *= k; my *= k; if (back && Math.abs(mx) < .5) { mx = mx < 0 ? -.92 : .92; } }
    mark.style.opacity = on ? .5 : 1; mark.style.transform = `translate(${clamp((mx * .5 + .5) * innerWidth, 60, innerWidth - 60) - 40}px,${clamp((.5 - my * .5) * innerHeight, 70, innerHeight - 120)}px)`;
    mark.lastChild.textContent = `${out ? (mx < 0 ? '◀ ' : '') : ''}${'ABC'[r]} · ${q | 0} m${out && mx >= 0 ? ' ▶' : ''}`;
    if (G.hold >= 1) { R.setState(2); G.score += 500; audio.reload(2); fx.arc(R.pos); G.phase = 'rest'; G.t = 0; obj('中继已上线', '侦测到新的敌对信号'); say('中继已上线'); }
  } else if (G.phase === 'rest' && G.t > 5) startWave(G.wave + 1);
}
function hud(dt) {
  const w = innerHeight / 2 / Math.tan(camera.fov * Math.PI / 360), sp = lerp(.011 + P.heat * .014 + Math.min(1, Math.hypot(P.v.x, P.v.z) / 7) * .014, .002, P.aim); $('cross').style.setProperty('--g', (4 + sp * w).toFixed(1) + 'px'); $('cross').style.opacity = 1 - P.aim * .95;
  $('healthBar').style.transform = `scaleX(${P.hp / 100})`; $('shieldBar').style.transform = `scaleX(${P.sh / 100})`; $('healthN').textContent = Math.ceil(P.hp); $('shieldN').textContent = Math.ceil(P.sh); $('ammoNum').textContent = P.ammo; $('scoreVal').textContent = String(G.score).padStart(6, '0');
  const l = clamp(1 - P.hp / 45, 0, 1); $('low').style.opacity = l * (.75 + .25 * Math.sin(G.time * 5)); pipe.hurt = l; if ((banT -= dt) <= 0) $('banner').classList.remove('on'); if ((hitT -= dt) <= 0) $('hitm').classList.remove('on', 'kill');
}

function reset() {
  Object.assign(P, { yaw: level.spawn.yaw, pitch: 0, hp: 100, sh: 100, shT: 0, ammo: MAG, heat: 0, reload: 0, dead: false, rx: 0, ry: 0, tx: 0, ty: 0, roll: 0, land: 0, landV: 0, ground: true }); P.p.set(level.spawn.x, 0, level.spawn.z); P.v.set(0, 0, 0); Object.assign(G, { score: 0, kills: 0, shots: 0, hits: 0, queue: [], hold: 0 });
  booms.length = hops.length = 0; for (const k of wrecks()) { k.live = true; k.hp = k.max; if (k.group) { k.group.position.y = 0; k.group.rotation.z = 0; } }
  enemies.clear(); fx.clear(); level.relays.forEach(r => r.setState(0)); for (const c of cores) if (c.live) c.fuse = -1; $('feed').textContent = $('dmg').textContent = ''; $('reload').classList.remove('on'); for (const k in key) key[k] = false; btn[0] = btn[2] = false; startWave(0);
}
// browsers refuse to re-capture the mouse for about a second after Esc, so keep trying
const lock = (n = 8) => { const r = $('gl').requestPointerLock?.(); r?.catch?.(() => { if (n > 0) setTimeout(() => G.mode === 'play' && !document.pointerLockElement && lock(n - 1), 250); }); };
function go(fresh) { audio.init(); audio.freeze(false); unaim(); btn[2] = key.Enter = key.NumpadEnter = false; keyAim.reset(); if (fresh) reset(); G.mode = 'play'; B.add('started', 'playing'); B.remove('paused', 'ended'); lock(); }
function pause() { if (G.mode !== 'play') return; G.mode = 'pause'; B.add('paused'); B.remove('playing'); audio.freeze(true); document.exitPointerLock?.(); }
function finish(win) { G.mode = 'end'; B.add('ended'); B.remove('playing'); document.exitPointerLock?.(); put($('endT'), win ? '任务完成' : '信号中断'); put($('endS'), '得分 {0}   击毁 {1}   命中率 {2}%   到达第 {3} 波', G.score, G.kills, G.shots ? (G.hits / G.shots * 100 | 0) : 0, G.wave + 1); }

let last = 0, fT = 0, fN = 0, ms = 0;
function frame(t) {
  requestAnimationFrame(frame); const raw = (t - last) / 1000; last = t; const dt = Math.min(.05, Math.max(.0005, raw)); fT += raw; fN++;
  if (fT > .5) { G.fps = fN / fT; if ($('showfps').checked) $('fps').textContent = `${G.fps | 0} FPS  ${(1000 / G.fps).toFixed(1)} ms  ${renderer.info.render.calls} DC  ${(renderer.info.render.triangles / 1000) | 0}K`; else $('fps').textContent = ''; fT = fN = 0; }
  step(G.mode === 'pause' ? 0 : dt); renderer.info.reset(); pipe.render(Math.max(dt, .001), fx.lights);
}
function step(dt) {
  if (dt > 0) {
    G.time += dt; const T = G.time;
    if (G.mode === 'play') { player(dt); if (!P.dead) rules(dt); hud(dt); }
    else if (G.mode === 'menu') { camera.position.set(level.spawn.x + Math.sin(T * .05) * 2.5, 2.1 + Math.sin(T * .09) * .35, level.spawn.z - 2 + Math.cos(T * .06) * 2); camera.rotation.set(.045 + Math.sin(T * .11) * .012, level.spawn.yaw + Math.sin(T * .07) * .09, 0); weapon.group.visible = false; camera.updateMatrixWorld(true); camera.getWorldPosition(ePlayer.pos); }
    if ((flowT -= dt) < 0) { flowT = .3; flow.update(P.p.x, P.p.z); }
    if (G.mode !== 'menu') enemies.update(dt, T, ePlayer);
    wreckTick(dt);
    for (const c of cores) if (c.live) { c.gm.emissiveIntensity = 4 + Math.sin(T * 3 + c.p.x) * 1.2 + (c.hp < 40 ? 5 + Math.sin(T * 40) * 4 : 0); c.g.children[2].rotation.y = T; if (c.fuse >= 0 && (c.fuse -= dt) < 0) { c.fuse = -1; blowCore(c); } }
    if ((steamT -= dt) < 0) { steamT = .16; const a = level.steamPoints; if (a.length) fx.steam(a[Math.random() * a.length | 0]); } if ((colT -= dt) < 0) { colT = .55; level.smokeColumns.forEach(c => fx.column(c)); }
    level.update(dt, T, camera.position); ground.update(T); sky.update(T, camera); fx.update(dt);
    camera.getWorldDirection(fwd); audio.listener(ePlayer.pos, fwd); if ((G.inT = (G.inT || 0) - dt) < 0) { G.inT = .25; audio.setIndoor(level.indoor(ePlayer.pos) ? 1 : 0); }
    const g = 92 / sun.shadow.mapSize.x * 4, cx = Math.round(camera.position.x / g) * g, cz = Math.round((camera.position.z - 8) / g) * g; sun.target.position.set(cx, 0, cz); sun.position.copy(SUN).multiplyScalar(95).add(sun.target.position); sun.target.updateMatrixWorld();
  }
}
function quality(q) { pipe.setQuality(q); fx.q = QUALITY[q].parts; fx.resize(); }
async function boot() {
  const t0 = performance.now(), L = async t => { (window.__boot ||= []).push([t, performance.now() - t0 | 0]); put($('loading'), t); await next(); await next(); }; $('play').disabled = true;
  await L('生成材质'); mats = createMaterials(renderer, 2); await L('构建天空'); sky = new Sky(renderer, scene, SUN); ground = makeGround(scene);
  await L('搭建工业区'); level = buildLevel(scene, mats, world, 2); flow = new Flow(world, 50);
  await L('编译特效'); pipe = new Pipeline(renderer, scene, camera, sun); fx = new FX({ renderer, scene, camera, pipeline: pipe, audio, ground, isWater: puddleAt }); fx.resize();
  weapon = new Weapon(mats); weapon.group.traverse(o => { if (o.material) { o.material.envMapIntensity = 1.6; if (!o.material.emissiveMap && !o.material.isMeshBasicMaterial) o.material.color.multiplyScalar(1.7); } }); camera.add(weapon.group); enemies = new Enemies({ scene, world, flow, fx, audio, mats, onKill, onPlayerHit: hurt });
  const mk = makeCoreParts(); for (const c of level.cores) { const { g, gm } = mk(); const p = c.pos.clone(); g.position.copy(p); g.rotation.y = c.yaw || 0; scene.add(g); cores.push({ p, g, gm, live: false, hp: 40, fuse: -1 }); } spawnCores();
  for (let i = 0; i < 50; i++) for (const c of level.smokeColumns) fx.column(c, i * .62); $('hud').append(mark); P.p.set(level.spawn.x, 0, level.spawn.z); P.yaw = level.spawn.yaw;
  await L('预热着色器'); const far = new V3(level.spawn.x, 1, level.spawn.z - 9); enemies.spawn('drone', far.x, far.z); enemies.spawn('strider', far.x + 2, far.z); enemies.spawn('brute', far.x - 3, far.z); fx.explosion(far, .2); for (const m of ['metal', 'glass', 'water', 'dirt', 'concrete']) fx.impact(m, far, UP); fx.trauma = 0; step(.016); weapon.group.visible = true; pipe.render(.016, fx.lights); enemies.clear(); fx.clear(); for (let i = 0; i < 50; i++) for (const c of level.smokeColumns) fx.column(c, i * .62); weapon.group.visible = false;
  addEventListener('resize', () => { camera.aspect = innerWidth / innerHeight; camera.updateProjectionMatrix(); pipe.resize(innerWidth, innerHeight); fx.resize(); });
  addEventListener('keydown', e => { if (G.mode === 'play' && (e.ctrlKey || /^(Space|Tab|Enter|NumpadEnter|Arrow.*)$/.test(e.code))) e.preventDefault(); if (!e.repeat) key[e.code] = true; if (e.code === 'KeyR' && G.mode === 'play') reload(); if (e.code === 'KeyF' && G.mode === 'play' && !e.repeat) A.latch = !A.latch; if (e.code === 'ShiftLeft') unaim(); if (e.code === 'Escape') pause(); if (e.code === 'KeyP' && !e.repeat) G.mode === 'pause' ? go(false) : pause(); }); addEventListener('keyup', e => key[e.code] = false);
  addEventListener('mousedown', e => { if (G.mode !== 'play') return; if (!document.pointerLockElement) lock(); btn[e.button] = true; if (e.button === 2) { A.off = A.latch; A.latch = false; A.t = performance.now(); } }); addEventListener('mouseup', e => { if (e.button === 2 && btn[2] && !A.off && G.mode === 'play' && performance.now() - A.t < 220) A.latch = true; btn[e.button] = false; }); addEventListener('contextmenu', e => e.preventDefault()); addEventListener('blur', () => { unaim(); btn[0] = btn[2] = false; for (const k in key) key[k] = false; });
  // W is next to the close-tab shortcuts (Cmd+W, Ctrl+W): ask before leaving a running game
  addEventListener('beforeunload', e => { if (G.mode === 'play' || G.mode === 'pause') { e.preventDefault(); e.returnValue = ''; } });
  addEventListener('mousemove', e => { if (G.mode !== 'play' || !document.pointerLockElement || P.dead) return; if (Math.abs(e.movementX) + Math.abs(e.movementY) > 2) keyAim.mouse(); const k = .0021 * G.sens * lerp(1, .62, P.aim), x = clamp(e.movementX, -300, 300) * k, y = clamp(e.movementY, -300, 300) * k; P.yaw -= x; P.pitch = clamp(P.pitch - y, -1.5, 1.5); P.lx += x; P.ly += y; });
  document.addEventListener('pointerlockchange', () => { if (!document.pointerLockElement && G.mode === 'play') pause(); });
  $('play').onclick = () => go(true); $('resume').onclick = () => go(false); $('again').onclick = $('retry').onclick = () => go(true); $('q').onchange = e => quality(+e.target.value);
  for (const [i, b] of [['vm', 'master'], ['vs', 'sfx'], ['va', 'ambient']]) $(i).oninput = e => audio.setVolume(b, +e.target.value); $('sens').oninput = e => G.sens = +e.target.value; $('diff').oninput = e => setDiff(e.target.value); let d0 = 2; try { d0 = localStorage.getItem('bh-diff') ?? 2; } catch { } setDiff(d0);
  for (const id of ['vm', 'vs', 'va', 'sens', 'shake']) $(id).addEventListener('input', e => { const v = +e.target.value; $(id + 'V').textContent = v >= 1 ? v.toFixed(2) : v.toFixed(2).replace(/^0/, ''); }); $('shake').oninput = e => G.shake = +e.target.value; $('mb').onchange = e => pipe.motion = e.target.checked ? 1 : 0;
  window.__bh = { keyAim, G, P, fx, pipe, enemies, world, level, cores, camera, scene, renderer, weapon, audio, flow, go, step, key, btn, blowCore, fire, finish, pause, quality, startWave };
  await L(''); $('play').disabled = false; requestAnimationFrame(t => { last = t; frame(t); });
}
boot().catch(e => { console.error(e); put($('loading'), '启动失败：{0}', e.message); });
