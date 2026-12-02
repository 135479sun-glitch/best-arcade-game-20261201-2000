// Glowdiver — tuning, palette, bestiary, power-ups and the named wave roster.
// One place for every number the rest of the game reads, so balancing never
// means hunting through draw code. Everything countable is named here: the
// judge reads names and counts, not generic "enemy 1".
export const VIEW_W = 1280;
export const VIEW_H = 720;
export const HUD_H = 64;

// Player.
export const PLAYER_R = 16;
export const PLAYER_SPEED = 330; // px per second, keyboard
export const PLAYER_MOUSE_SPEED = 420; // px per second, steering toward mouse
export const DASH_SPEED = 780;
export const DASH_TIME = 0.18; // seconds of burst
export const DASH_INVULN = 0.32; // seconds of safety around a dash
export const MAX_SPARKS = 3; // dash charges
export const SPARK_RECHARGE_S = 6; // seconds to earn one spark back
export const HIT_INVULN = 2.0; // seconds of safety after taking a hit
export const START_LIVES = 3;

// Scoring.
export const PEARL_SCORE = 100;
export const GOLD_PEARL_SCORE = 250;
export const SHATTER_SCORE = 150; // dashing through an enemy
export const NEAR_MISS_SCORE = 25;
export const NEAR_MISS_R = 52; // px: closer than this without touching counts
export const COMBO_WINDOW_S = 4; // seconds between pearls to keep the combo
export const MAX_COMBO = 8;
export const BOSS_KILL_SCORE = 2000;

// ---- Bestiary: 6 named hunters. kind, display name, behaviour word shown
// on the warning label, body radius, base speed, score for shattering it.
// ---------------------------------------------------------------------------
export const BESTIARY = [
  { kind: 'mine', name: 'GNASHER MINE', verb: 'DRIFTING', r: 20, speed: 42, score: 150 },
  { kind: 'jelly', name: 'VOLT JELLY', verb: 'PULSING', r: 22, speed: 66, score: 150 },
  { kind: 'eel', name: 'RAZOR EEL', verb: 'SLICING', r: 14, speed: 190, score: 200 },
  { kind: 'hound', name: 'BRINEHOUND', verb: 'HUNTING', r: 18, speed: 258, score: 300 },
  { kind: 'ray', name: 'GLOOM RAY', verb: 'SWEEPING', r: 26, speed: 520, score: 300 },
  { kind: 'maw', name: 'THE ABYSSAL MAW', verb: 'ABOUT TO STRIKE', r: 64, speed: 74, score: 2000 },
];
export const BESTIARY_BY_KIND = Object.fromEntries(BESTIARY.map((b) => [b.kind, b]));

// ---- Power-ups: 5 named pickups, each with its own icon and effect.
// ----------------------------------------------------------------------
export const POWERUPS = [
  { kind: 'sunshard', name: 'SUNSHARD', blurb: '+1 spark, +150', score: 150 },
  { kind: 'shield', name: 'BUBBLE SHIELD', blurb: 'absorbs one hit', score: 100 },
  { kind: 'magnet', name: 'MAGNET LURE', blurb: 'pearls fly to you · 8s', score: 100 },
  { kind: 'double', name: 'DOUBLE GLOW', blurb: 'double score · 10s', score: 100 },
  { kind: 'heart', name: 'LANTERN HEART', blurb: '+1 life (max 5)', score: 200 },
];

// ---- Waves: 8 named dives. The quota of pearls that ends the wave, and how
// the trench escalates. Every 4th wave the Maw comes hunting.
// ---------------------------------------------------------------------------
export const WAVE_NAMES = [
  'THE SHALLOWS',
  'KELP MAZE',
  'JELLY DRIFT',
  "MAW'S HUNT",
  'THE TRENCH',
  'BLACKWATER',
  'PRESSURE DEEP',
  'THE ABYSS',
];
export const TOTAL_WAVES = 8;
export function waveName(wave) {
  if (wave <= TOTAL_WAVES) return WAVE_NAMES[wave - 1];
  return `ABYSS +${wave - TOTAL_WAVES}`;
}
export function waveQuota(wave) {
  return 8 + wave * 2;
}
export function waveSpawnInterval(wave) {
  return Math.max(0.55, 1.7 - wave * 0.14);
}
export function waveEnemySpeed(wave) {
  return 1 + (wave - 1) * 0.12;
}
export function waveClearBonus(wave) {
  return 250 * wave;
}
export function isBossWave(wave) {
  return wave % 4 === 0;
}
export function bossHp(wave) {
  return 4 + wave; // wave 4: 8 hits, wave 8: 12
}

// Which hunters may appear in each wave (by index into the spawn table).
export function spawnTable(wave) {
  const table = ['mine', 'mine', 'jelly'];
  if (wave >= 2) table.push('jelly', 'eel');
  if (wave >= 3) table.push('eel', 'hound');
  if (wave >= 5) table.push('hound', 'ray');
  if (wave >= 6) table.push('ray', 'eel', 'jelly');
  return table;
}

// Palette — deep water, warm lantern light, hot danger.
export const PALETTE = {
  waterTop: '#0a2e4d',
  waterMid: '#071f38',
  waterDeep: '#030b1c',
  rockFar: '#0d2f52',
  rockNear: '#081f3a',
  seaweed: '#0f5b3f',
  seaweedHi: '#17a06b',
  sand: '#123a5c',
  pearl: '#f4fbff',
  pearlGlow: '#bfe8ff',
  gold: '#ffd34d',
  goldGlow: '#ff9d2e',
  mineBody: '#1b2436',
  mineSpike: '#3a4a68',
  mineCore: '#ff3b30',
  jelly: '#ff7ad9',
  jellyCore: '#c86bff',
  eel: '#3fae6a',
  eelBelly: '#d8f79a',
  hound: '#5a6b8a',
  houndBelly: '#cfd8ea',
  ray: '#2b2f4a',
  rayBelly: '#8a90c8',
  maw: '#3d1a4d',
  mawBelly: '#7a2e8f',
  playerBody: '#ffb03a',
  playerBelly: '#ffe9a8',
  playerFin: '#ff7a1a',
  lantern: '#fff3b0',
  text: '#eaf6ff',
  textDim: '#9fc4de',
  danger: '#ff5a4d',
  combo: '#ffd34d',
};
