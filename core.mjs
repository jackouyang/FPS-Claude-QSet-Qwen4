export const ROOM = Object.freeze({ width: 12, height: 10, playerRadius: 0.25, speed: 3 });

export function createState() {
  return {
    player: { x: 2, y: 5, angle: 0 },
    targets: [
      { id: 'amber', x: 5, y: 5, radius: 0.35, active: true },
      { id: 'mint', x: 7, y: 3, radius: 0.35, active: true },
      { id: 'violet', x: 9, y: 7, radius: 0.35, active: true },
    ],
    score: 0,
  };
}

export function updatePlayer(state, _input, _seconds, _lookDelta = 0) {
  return state;
}

export function shoot(state) {
  return { state, hit: null };
}

export function restart(_state) {
  return createState();
}
