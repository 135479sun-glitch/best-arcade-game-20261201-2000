// Screenshot scenes: deterministic staged states of the real game, built
// from the same World the player plays. Each shot is a different state of
// the game — early dive, mid-game chaos, the boss wave, game over — never
// the same view re-lit. The world is frozen after staging so the frame the
// browser captures is stable, and it is still the game's own render loop
// drawing it.
import { makeRng } from './random.js';
import { waveQuota, bossHp, waveName } from './config.js';

function placePearls(world, rng, n, goldAt = -1) {
  for (let i = 0; i < n; i++) {
    world.spawnPearl(i === goldAt);
  }
  // Spread them out instead of letting the spawn cluster them.
  world.pearls.forEach((p, i) => {
    p.x = 180 + ((i * 173) % 900);
    p.y = 150 + ((i * 211) % 420);
  });
}

function placeEnemy(world, kind, x, y, extra = {}) {
  const e = world.spawnEnemy(kind);
  Object.assign(e, { x, y }, extra);
  if (kind === 'jelly' || kind === 'eel') e.baseY = y;
  if (kind === 'ray') {
    e.state = 'sweep';
    e.vx = -e.speed;
  }
  return e;
}

function setScore(world, score, combo, wavePearls, wave) {
  world.score = score;
  world.combo = combo;
  world.comboTimer = 3;
  world.maxCombo = combo;
  world.wave = wave;
  world.waveQuota = waveQuota(wave);
  world.wavePearls = wavePearls;
  world.depthM = 12 + (wave - 1) * 42 + 18;
  world.time = 18 + wave * 41;
  // The banner must name this wave, not the wave startWave announced.
  world.banner = { text: `WAVE ${wave} — ${waveName(wave)}`, sub: `COLLECT ${world.waveQuota} PEARLS TO CLEAR IT`, t: 2.6 };
}

function freeze(world) {
  world.frozen = true;
  world.state = 'playing';
}

// Shot 1 — the early dive: wave 1, the shallows, a mine and a jelly, pearls
// ahead, combo just starting. The HUD reads clean at contact-sheet size.
export function sceneEarly(world) {
  const rng = makeRng(101);
  world.startPlaying();
  setScore(world, 350, 2, 3, 1);
  world.pearlsEaten = 3;
  world.time = 18;
  world.player.x = 330;
  world.player.y = 380;
  world.player.angle = 0.1;
  placePearls(world, rng, 6, 4);
  placeEnemy(world, 'mine', 1020, 430);
  placeEnemy(world, 'jelly', 1040, 480);
  world.banner = { text: 'WAVE 1 — THE SHALLOWS', sub: 'COLLECT 10 PEARLS TO CLEAR IT', t: 2.6 };
  freeze(world);
}

// Shot 2 — mid-game chaos: wave 3, Jelly Drift, combo x6, magnet and double
// glow both live, a shield on, five hunters on screen, popups flying.
export function sceneMid(world) {
  const rng = makeRng(303);
  world.startPlaying();
  setScore(world, 4850, 6, 9, 3);
  world.pearlsEaten = 31;
  world.goldEaten = 3;
  world.shattered = 11;
  world.nearMisses = 7;
  world.powerupsTaken = 4;
  world.wavesCleared = 2;
  world.dashes = 14;
  world.magnetT = 6.5;
  world.doubleT = 7.2;
  world.shield = true;
  world.sparks = 2;
  world.lives = 3;
  world.time = 141;
  world.player.x = 520;
  world.player.y = 360;
  world.player.angle = -0.2;
  world.player.dashT = 0.1;
  placePearls(world, rng, 7, 2);
  world.spawnPowerup('magnet');
  world.powerups[0].x = 780;
  world.powerups[0].y = 240;
  world.spawnPowerup('sunshard');
  world.powerups[1].x = 240;
  world.powerups[1].y = 560;
  placeEnemy(world, 'jelly', 820, 300);
  placeEnemy(world, 'jelly', 980, 520);
  placeEnemy(world, 'eel', 1080, 240);
  placeEnemy(world, 'hound', 1120, 430);
  placeEnemy(world, 'mine', 700, 560);
  placeEnemy(world, 'ray', 1150, 180);
  world.addPopup(470, 410, 'PEARL x6 +600', '#eaf6ff', 19);
  world.addPopup(780, 390, 'SHATTER RAZOR EEL +200', '#eaf6ff', 19);
  world.addPopup(980, 480, 'CLOSE +25', '#9fc4de', 16);
  world.burst(880, 420, '#ff9d2e', 12, 180);
  freeze(world);
}

// Shot 3 — the boss wave: wave 4, the Abyssal Maw is in, HP bar under the
// HUD, a hound and a jelly closing in, lives down to two.
export function sceneBoss(world) {
  const rng = makeRng(404);
  world.startPlaying();
  setScore(world, 9200, 4, 5, 4);
  world.pearlsEaten = 52;
  world.goldEaten = 5;
  world.shattered = 19;
  world.nearMisses = 11;
  world.powerupsTaken = 7;
  world.wavesCleared = 3;
  world.dashes = 26;
  world.lives = 2;
  world.sparks = 1;
  world.time = 223;
  world.player.x = 420;
  world.player.y = 400;
  world.player.angle = 0.15;
  placePearls(world, rng, 5, 1);
  world.spawnBoss();
  const hp = bossHp(4);
  world.boss.maxHp = hp;
  world.boss.hp = hp - 2;
  world.boss.x = 1010;
  world.boss.y = 450;
  world.boss.seen = true;
  world.boss.t = 1.4;
  placeEnemy(world, 'hound', 1080, 200);
  placeEnemy(world, 'jelly', 1000, 540);
  placeEnemy(world, 'mine', 760, 180);
  world.addPopup(700, 480, 'MAW HIT 2/8', '#ff5a4d', 22);
  world.banner = { text: 'THE ABYSSAL MAW', sub: 'DASH THROUGH IT TO WOUND IT — MIND ITS JAWS', t: 3.2 };
  freeze(world);
}

// Shot 4 — game over: the light fades, final score big, the whole dive log
// counted out, wave reached named.
export function sceneOver(world) {
  world.startPlaying();
  setScore(world, 12450, 0, 4, 5);
  world.pearlsEaten = 87;
  world.goldEaten = 9;
  world.shattered = 24;
  world.nearMisses = 16;
  world.powerupsTaken = 11;
  world.wavesCleared = 4;
  world.bossesBeaten = 1;
  world.dashes = 41;
  world.maxCombo = 8;
  world.lives = 0;
  world.sparks = 0;
  world.time = 287;
  world.best = 12450;
  world.player.x = 640;
  world.player.y = 420;
  world.burst(640, 420, '#ff5a4d', 24, 240);
  world.burst(640, 420, '#ffb03a', 16, 200);
  world.state = 'over';
  world.frozen = true;
}

// ?shot=early|mid|boss|over — returns the scene builder, or null.
export function sceneForShot(name) {
  if (name === 'early') return sceneEarly;
  if (name === 'mid') return sceneMid;
  if (name === 'boss') return sceneBoss;
  if (name === 'over') return sceneOver;
  return null;
}
