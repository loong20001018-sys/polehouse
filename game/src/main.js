// Boot and fixed-timestep 60Hz loop for POLEHOUSE.
// Supports ?shot=cover|play|end|menu&seed=N for deterministic screenshot capture
// (paints two frames and sets window.__shotReady = true).
import { STEP } from './config.js';
import { createRandom } from './random.js';
import { createAudio } from './audio.js';
import { createWorld } from './world.js';
import { createRenderer } from './render.js';
import { createInput } from './input.js';
import { stageShot } from './shots.js';

const MAX_FRAME = 0.25;

const params = new URLSearchParams(window.location.search);
const shot = params.get('shot');
const seedParam = Number.parseInt(params.get('seed') ?? '', 10);
const seed = Number.isInteger(seedParam) ? seedParam : 1;

const canvas = document.getElementById('game');
const statusEl = document.getElementById('status');

const audio = createAudio(!shot);
const world = createWorld(createRandom(seed), audio);
const renderer = createRenderer(canvas);

function announce(message) {
  if (statusEl) statusEl.textContent = message;
}

function runShot(name) {
  stageShot(name, world);
  let painted = 0;
  function paint() {
    renderer.draw(world.state);
    painted += 1;
    if (painted < 2) {
      requestAnimationFrame(paint);
    } else {
      window.__shotReady = true;
    }
  }
  requestAnimationFrame(paint);
}

function runGame() {
  const input = createInput(canvas, world, renderer, audio);
  let accumulator = 0;
  let last = performance.now();

  announce('POLEHOUSE ready. Drag stone to aim and release; hold mouse while sliding to sweep and charge.');

  function frame(now) {
    requestAnimationFrame(frame);
    const dt = Math.min((now - last) / 1000, MAX_FRAME);
    last = now;
    accumulator += dt;

    while (accumulator >= STEP) {
      world.step(STEP, input.getSweepInput());
      accumulator -= STEP;
    }
    renderer.draw(world.state);
  }

  requestAnimationFrame(frame);
}

if (shot) runShot(shot);
else runGame();
