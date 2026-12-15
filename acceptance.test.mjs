import { test } from 'node:test';
import assert from 'node:assert/strict';
import { ROOM, createState, updatePlayer, shoot, restart } from './core.mjs';

const near = (actual, expected) => assert(Math.abs(actual - expected) < 1e-6, `${actual} differs from ${expected}`);

test('forward follows the current heading and preserves the original state', () => {
  const state = createState();
  state.player.angle = Math.PI / 2;
  const moved = updatePlayer(state, { forward: 1 }, 0.2);
  near(moved.player.x, 2);
  near(moved.player.y, 5.6);
  near(state.player.y, 5);
});

test('diagonal movement has the same speed as straight movement', () => {
  const state = createState();
  const diagonal = updatePlayer(state, { forward: 1, strafe: 1 }, 0.2);
  near(Math.hypot(diagonal.player.x - 2, diagonal.player.y - 5), 0.6);
});

test('the player stays inside the room and mouse movement changes heading', () => {
  const state = createState();
  state.player.x = ROOM.width - 0.3;
  const moved = updatePlayer(state, { forward: 1 }, 0.2);
  near(moved.player.x, ROOM.width - ROOM.playerRadius);
  near(updatePlayer(state, {}, 0, 0.2).player.angle, 0.2);
});

test('one shot removes only the closest target on the aim ray', () => {
  const state = createState();
  state.targets = [...state.targets, { id: 'behind', x: 8, y: 5, radius: 0.35, active: true }];
  const shot = shoot(state);
  assert.equal(shot.hit, 'amber');
  assert.equal(shot.state.score, 1);
  assert.equal(shot.state.targets.find(t => t.id === 'amber').active, false);
  assert.equal(shot.state.targets.find(t => t.id === 'behind').active, true);
  assert.equal(state.targets[0].active, true);
});

test('a miss has no effect and a spent target does not score again', () => {
  const state = createState();
  const shot = shoot(state);
  assert.equal(shoot(shot.state).hit, null);
  assert.equal(shoot(shot.state).state.score, 1);
  state.player.angle = Math.PI;
  assert.equal(shoot(state).hit, null);
  assert.equal(shoot(state).state.score, 0);
});

test('a target outside the room cannot be hit through the wall', () => {
  const state = createState();
  state.targets = [{ id: 'outside', x: ROOM.width + 1, y: 5, radius: 0.2, active: true }];
  assert.equal(shoot(state).hit, null);
});

test('restart restores score, heading and all original targets', () => {
  const state = createState();
  const changed = { ...state, player: { x: 4, y: 6, angle: 2 }, score: 3, targets: [] };
  assert.deepEqual(restart(changed), state);
});
