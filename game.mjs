import { createState, restart } from './core.mjs';

const canvas = document.querySelector('#arena');
const context = canvas.getContext('2d');
const score = document.querySelector('#score');
let state = createState();

function render() {
  context.clearRect(0, 0, canvas.width, canvas.height);
  score.textContent = String(state.score);
}

document.querySelector('#restart').addEventListener('click', () => {
  state = restart(state);
  render();
});
render();
