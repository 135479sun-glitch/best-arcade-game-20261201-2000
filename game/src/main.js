// Glowdiver boot: canvas, the state machine (title / playing / over, plus
// the codex overlay), the frame loop, and the screenshot hook (?shot=).
// The game itself lives in world.js (simulation) and render.js (drawing).
import { VIEW_W, VIEW_H } from './config.js';
import { World } from './world.js';
import { Renderer } from './render.js';
import { Input } from './input.js';
import { SoundBank } from './audio.js';
import { sceneForShot } from './shots.js';

const canvas = document.getElementById('game');
canvas.width = VIEW_W;
canvas.height = VIEW_H;

const world = new World(20261201);
const renderer = new Renderer(canvas);
const input = new Input(canvas);
const sounds = new SoundBank();

let showCodex = false;
let last = performance.now();

// A screenshot scene (?shot=early|mid|boss|over) stages a frozen state of
// the real game and the loop draws it; a debug handle (?debug=1) lets a
// play-test drive the same world. Neither changes how the game plays.
const params = new URLSearchParams(window.location.search);
const shotScene = sceneForShot(params.get('shot') || '');
if (shotScene) {
  shotScene(world);
} else {
  world.state = 'title';
}
if (params.has('debug')) {
  window.GLOWDIVER = { world, input, sounds };
}

function handleStateKeys() {
  if (world.state === 'title') {
    if (input.wasPressed('Enter', 'Space') || input.mouseClicked) {
      sounds.resume();
      world.startPlaying();
      input.endFrame(0); // the press that started the dive must not also dash
    }
  } else if (world.state === 'over') {
    if (input.wasPressed('KeyR', 'Enter', 'Space') || input.mouseClicked) {
      sounds.resume();
      world.startPlaying();
      showCodex = false;
      input.endFrame(0);
    }
  } else if (world.state === 'playing') {
    if (input.wasPressed('KeyC')) showCodex = !showCodex;
    if (input.wasPressed('KeyM')) sounds.muted = !sounds.muted;
  }
  // The codex also opens from the title screen, so the bestiary is readable
  // before the first dive.
  if (world.state === 'title' && input.wasPressed('KeyC')) showCodex = !showCodex;
  if (input.wasPressed('Escape')) showCodex = false;
}

function frame(now) {
  const dt = Math.min(0.05, (now - last) / 1000);
  last = now;
  handleStateKeys();
  if (world.state === 'playing' && !world.frozen && !showCodex) {
    world.update(dt, input, sounds);
  } else if (world.state === 'title') {
    // The title screen stays alive: water moves behind it.
    world.time += dt;
    world.updateScenery(dt);
  } else if (world.state === 'over') {
    world.time += dt;
    world.updateParticles(dt);
    world.updatePopups(dt);
  }
  renderer.render(world, showCodex);
  input.endFrame(dt);
  requestAnimationFrame(frame);
}

requestAnimationFrame(frame);
