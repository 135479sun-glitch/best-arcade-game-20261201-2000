// Glowdiver world: the whole simulation. Spawning, waves and the boss, the
// player (swim, dash, sparks), collisions, scoring, combos and the dive log
// the game-over screen and the codex read. Rendering lives in render.js;
// this file only moves numbers and decides what happened.
import {
  VIEW_W, VIEW_H, HUD_H, PLAYER_R, PLAYER_SPEED, PLAYER_MOUSE_SPEED,
  DASH_SPEED, DASH_TIME, DASH_INVULN, MAX_SPARKS, SPARK_RECHARGE_S,
  HIT_INVULN, START_LIVES, PEARL_SCORE, GOLD_PEARL_SCORE, SHATTER_SCORE,
  NEAR_MISS_SCORE, NEAR_MISS_R, COMBO_WINDOW_S, MAX_COMBO, BOSS_KILL_SCORE,
  BESTIARY_BY_KIND, POWERUPS, waveName, waveQuota, waveSpawnInterval,
  waveEnemySpeed, waveClearBonus, isBossWave, bossHp, spawnTable,
} from './config.js';
import { makeRng, seedFromString } from './random.js';

const TAU = Math.PI * 2;

function dist(ax, ay, bx, by) {
  return Math.hypot(ax - bx, ay - by);
}

export class World {
  constructor(seed = 20261201) {
    this.rng = makeRng(seed);
    this.reset();
  }

  reset() {
    const rng = this.rng;
    this.time = 0;
    this.state = 'title'; // title | playing | over
    this.score = 0;
    this.best = 0;
    this.lives = START_LIVES;
    this.sparks = MAX_SPARKS;
    this.sparkTimer = 0;
    this.shield = false;
    this.magnetT = 0;
    this.doubleT = 0;
    this.combo = 0;
    this.comboTimer = 0;
    this.maxCombo = 0;
    this.wave = 1;
    this.wavePearls = 0;
    this.waveQuota = waveQuota(1);
    this.depthM = 12;
    this.pearlsEaten = 0;
    this.goldEaten = 0;
    this.shattered = 0;
    this.nearMisses = 0;
    this.dashes = 0;
    this.wavesCleared = 0;
    this.bossesBeaten = 0;
    this.powerupsTaken = 0;
    this.byType = {}; // kind -> { seen, shattered }
    for (const b of Object.values(BESTIARY_BY_KIND)) this.byType[b.kind] = { seen: 0, shattered: 0 };
    this.powerupCounts = {};
    for (const p of POWERUPS) this.powerupCounts[p.kind] = 0;

    this.player = {
      x: 300, y: 360, vx: 0, vy: 0, angle: 0,
      dashT: 0, dashDx: 1, dashDy: 0, invulnT: 0, bobT: rng.next() * TAU,
    };
    this.pearls = [];
    this.powerups = [];
    this.enemies = [];
    this.particles = [];
    this.popups = [];
    this.boss = null;
    this.spawnT = 1.2;
    this.pearlT = 0.4;
    this.powerupT = 12;
    this.banner = null;
    this.shake = 0;
    this.flash = 0;
    this.frozen = false;
    this.bossWarned = false;
    this.rayWarned = false;

    // Fixed scenery, seeded once per world so the trench looks the same
    // every run of the same seed: ridges, seaweed, plankton, bubbles.
    this.ridges = [this.makeRidge(0.35, 90), this.makeRidge(0.6, 150)];
    this.seaweed = [];
    for (let i = 0; i < 26; i++) {
      this.seaweed.push({
        x: rng.range(0, VIEW_W), h: rng.range(50, 150),
        phase: rng.range(0, TAU), sway: rng.range(6, 18),
      });
    }
    this.plankton = [];
    for (let i = 0; i < 90; i++) {
      this.plankton.push({
        x: rng.range(0, VIEW_W), y: rng.range(0, VIEW_H),
        r: rng.range(0.8, 2.4), drift: rng.range(4, 16), tw: rng.range(0, TAU),
      });
    }
    this.bubbles = [];
    for (let i = 0; i < 24; i++) {
      this.bubbles.push({
        x: rng.range(0, VIEW_W), y: rng.range(0, VIEW_H),
        r: rng.range(2, 6), speed: rng.range(18, 55),
      });
    }
    this.pearlSeed = seedFromString('pearls');
  }

  makeRidge(parallax, baseY) {
    const rng = this.rng;
    const pts = [];
    let y = baseY;
    for (let x = -40; x <= VIEW_W + 40; x += 90) {
      y = Math.max(30, Math.min(220, y + rng.range(-46, 46)));
      pts.push({ x, y });
    }
    return { parallax, pts };
  }

  // ---- waves ------------------------------------------------------------
  startWave() {
    const name = waveName(this.wave);
    this.waveQuota = waveQuota(this.wave);
    this.wavePearls = 0;
    this.banner = { text: `WAVE ${this.wave} — ${name}`, sub: `COLLECT ${this.waveQuota} PEARLS TO CLEAR IT`, t: 2.6 };
    this.bossWarned = false;
    if (isBossWave(this.wave)) {
      this.spawnBoss();
    }
  }

  spawnBoss() {
    const hp = bossHp(this.wave);
    this.boss = {
      kind: 'maw', x: VIEW_W + 120, y: 300, vx: 0, vy: 0, r: 64,
      hp, maxHp: hp, t: 0, flashT: 0, seen: false,
    };
    this.byType.maw.seen += 1;
    this.banner = { text: 'THE ABYSSAL MAW', sub: 'DASH THROUGH IT TO WOUND IT — MIND ITS JAWS', t: 3.2 };
  }

  completeWave() {
    const bonus = waveClearBonus(this.wave);
    this.score += bonus;
    this.wavesCleared += 1;
    this.depthM += 42;
    this.addPopup(640, 300, `WAVE CLEAR +${bonus}`, '#ffd34d', 30);
    this.wave += 1;
    this.startWave();
    return bonus;
  }

  // ---- spawning ---------------------------------------------------------
  spawnPearl(gold = false) {
    const rng = this.rng;
    this.pearls.push({
      kind: gold ? 'gold' : 'pearl',
      x: rng.range(90, VIEW_W - 60), y: rng.range(110, VIEW_H - 90),
      r: gold ? 14 : 10, t: rng.range(0, TAU), bob: rng.range(6, 14),
      vx: rng.range(-8, 8),
    });
  }

  spawnPowerup(kind) {
    const rng = this.rng;
    const kinds = POWERUPS.map((p) => p.kind);
    const pick = kind || kinds[Math.floor(rng.next() * kinds.length)];
    this.powerups.push({
      kind: pick, x: rng.range(120, VIEW_W - 120), y: rng.range(130, VIEW_H - 110),
      r: 16, t: 0,
    });
  }

  spawnEnemy(kind) {
    const rng = this.rng;
    const def = BESTIARY_BY_KIND[kind];
    const speedMul = waveEnemySpeed(this.wave);
    const e = {
      kind, x: 0, y: 0, vx: 0, vy: 0, r: def.r, t: rng.range(0, TAU),
      phase: rng.range(0, TAU), speed: def.speed * speedMul,
      countedNear: false, flashT: 0, seed: rng.next() * 1000,
    };
    if (kind === 'mine') {
      e.x = VIEW_W + 40; e.y = rng.range(110, VIEW_H - 70);
      e.vx = -e.speed; e.vy = rng.range(-12, 12);
    } else if (kind === 'jelly') {
      e.x = VIEW_W + 40; e.y = rng.range(120, VIEW_H - 80);
      e.vx = -e.speed; e.baseY = e.y; e.amp = rng.range(40, 90);
    } else if (kind === 'eel') {
      e.x = VIEW_W + 60; e.y = rng.range(130, VIEW_H - 100);
      e.vx = -e.speed; e.baseY = e.y; e.amp = rng.range(50, 110); e.len = rng.range(90, 150);
    } else if (kind === 'hound') {
      // Hounds slip in from a random edge and hunt.
      const edge = Math.floor(rng.next() * 4);
      if (edge === 0) { e.x = -40; e.y = rng.range(120, VIEW_H - 60); }
      else if (edge === 1) { e.x = VIEW_W + 40; e.y = rng.range(120, VIEW_H - 60); }
      else if (edge === 2) { e.x = rng.range(0, VIEW_W); e.y = 90; }
      else { e.x = rng.range(0, VIEW_W); e.y = VIEW_H + 40; }
    } else if (kind === 'ray') {
      // Rays telegraph first: they wait off-screen, then sweep.
      e.x = VIEW_W + 80; e.y = rng.range(150, VIEW_H - 120);
      e.vx = 0; e.state = 'warn'; e.warnT = 1.1; e.sweepDir = -1;
    }
    this.enemies.push(e);
    this.byType[kind].seen += 1;
    return e;
  }

  // ---- particles & popups ------------------------------------------------
  burst(x, y, color, n, speed = 160) {
    for (let i = 0; i < n; i++) {
      const a = this.rng.range(0, TAU);
      const s = this.rng.range(speed * 0.3, speed);
      this.particles.push({
        x, y, vx: Math.cos(a) * s, vy: Math.sin(a) * s,
        r: this.rng.range(2, 5), color, life: this.rng.range(0.35, 0.8), maxLife: 0.8,
      });
    }
  }

  addPopup(x, y, text, color, size = 20) {
    this.popups.push({ x, y, text, color, size, life: 1.1, maxLife: 1.1 });
  }

  addScore(base, x, y, label) {
    const mult = this.doubleT > 0 ? 2 : 1;
    const gained = base * Math.max(1, this.combo) * mult;
    this.score += gained;
    if (label) this.addPopup(x, y, `${label} +${gained}`, '#eaf6ff', 19);
    return gained;
  }

  // ---- player ------------------------------------------------------------
  hurtPlayer(srcX, srcY) {
    const p = this.player;
    if (p.invulnT > 0 || p.dashT > 0) return false;
    if (this.shield) {
      this.shield = false;
      this.burst(p.x, p.y, '#bfe8ff', 22, 220);
      this.addPopup(p.x, p.y - 34, 'SHIELD SAVED YOU', '#bfe8ff', 20);
      p.invulnT = 1.2;
      this.sounds?.shieldBreak();
      return false;
    }
    this.lives -= 1;
    this.combo = 0;
    this.comboTimer = 0;
    p.invulnT = HIT_INVULN;
    this.shake = 14;
    this.flash = 0.55;
    this.burst(p.x, p.y, '#ff5a4d', 30, 260);
    this.burst(p.x, p.y, '#ffb03a', 18, 200);
    this.sounds?.hit();
    if (this.lives <= 0) {
      this.gameOver();
    }
    return true;
  }

  gameOver() {
    this.state = 'over';
    this.best = Math.max(this.best, this.score);
    this.sounds?.gameOver();
  }

  startPlaying() {
    this.reset();
    this.state = 'playing';
    this.startWave();
    // Opening pearls so the first seconds already pay.
    for (let i = 0; i < 5; i++) this.spawnPearl(false);
    this.spawnPowerup('sunshard');
  }

  // ---- per-frame update ----------------------------------------------------
  update(dt, input, sounds) {
    this.sounds = sounds;
    if (this.frozen || this.state !== 'playing') return;
    this.time += dt;
    const p = this.player;
    p.bobT += dt * 3;

    // Timers.
    if (p.invulnT > 0) p.invulnT -= dt;
    if (this.comboTimer > 0) {
      this.comboTimer -= dt;
      if (this.comboTimer <= 0) this.combo = 0;
    }
    if (this.magnetT > 0) this.magnetT -= dt;
    if (this.doubleT > 0) this.doubleT -= dt;
    if (this.sparkTimer > 0) {
      this.sparkTimer -= dt;
      if (this.sparkTimer <= 0 && this.sparks < MAX_SPARKS) {
        this.sparks += 1;
        this.sparkTimer = SPARK_RECHARGE_S;
      }
    } else if (this.sparks < MAX_SPARKS) {
      this.sparkTimer = SPARK_RECHARGE_S;
    }
    if (this.banner) {
      this.banner.t -= dt;
      if (this.banner.t <= 0) this.banner = null;
    }
    if (this.shake > 0) this.shake = Math.max(0, this.shake - dt * 40);
    if (this.flash > 0) this.flash = Math.max(0, this.flash - dt * 1.6);

    this.updatePlayer(dt, input, sounds);
    this.updateSpawns(dt);
    this.updatePearls(dt);
    this.updatePowerups(dt);
    this.updateEnemies(dt);
    this.updateBoss(dt, sounds);
    this.updateParticles(dt);
    this.updatePopups(dt);
    this.updateScenery(dt);

    // Wave quota met (and no boss still alive) -> next wave.
    if (this.wavePearls >= this.waveQuota && !this.boss) {
      const bonus = this.completeWave();
      sounds?.waveClear();
      void bonus;
    }
    sounds?.musicTick(dt);
  }

  updatePlayer(dt, input, sounds) {
    const p = this.player;
    if (p.dashT > 0) {
      p.dashT -= dt;
      p.x += p.dashDx * DASH_SPEED * dt;
      p.y += p.dashDy * DASH_SPEED * dt;
    } else {
      let mx = 0;
      let my = 0;
      if (input.up) my -= 1;
      if (input.down) my += 1;
      if (input.left) mx -= 1;
      if (input.right) mx += 1;
      if (mx !== 0 || my !== 0) {
        const len = Math.hypot(mx, my);
        p.vx = (mx / len) * PLAYER_SPEED;
        p.vy = (my / len) * PLAYER_SPEED;
        p.angle = Math.atan2(p.vy, p.vx);
      } else if (input.mouseFresh) {
        // Steer toward the mouse when it moved recently.
        const dx = input.mouseX - p.x;
        const dy = input.mouseY - p.y;
        const d = Math.hypot(dx, dy);
        if (d > 6) {
          const sp = Math.min(PLAYER_MOUSE_SPEED, d * 6);
          p.vx = (dx / d) * sp;
          p.vy = (dy / d) * sp;
          p.angle = Math.atan2(dy, dx);
        } else {
          p.vx *= 0.86;
          p.vy *= 0.86;
        }
      } else {
        p.vx *= 0.86;
        p.vy *= 0.86;
      }
      p.x += p.vx * dt;
      p.y += p.vy * dt;
    }
    // Dash: Space or click, costs one spark, and the dash itself is the weapon.
    if (input.dash && this.sparks > 0 && p.dashT <= 0) {
      this.sparks -= 1;
      this.dashes += 1;
      p.dashT = DASH_TIME;
      p.invulnT = Math.max(p.invulnT, DASH_INVULN);
      const speed = Math.hypot(p.vx, p.vy);
      if (speed > 40) {
        p.dashDx = p.vx / speed;
        p.dashDy = p.vy / speed;
      } else if (input.mouseFresh) {
        const dx = input.mouseX - p.x;
        const dy = input.mouseY - p.y;
        const d = Math.hypot(dx, dy) || 1;
        p.dashDx = dx / d;
        p.dashDy = dy / d;
      } else {
        p.dashDx = Math.cos(p.angle);
        p.dashDy = Math.sin(p.angle);
      }
      p.angle = Math.atan2(p.dashDy, p.dashDx);
      this.burst(p.x, p.y, '#bfe8ff', 10, 140);
      sounds?.dash();
    }
    // Keep the diver inside the trench.
    p.x = Math.max(24, Math.min(VIEW_W - 24, p.x));
    p.y = Math.max(HUD_H + 16, Math.min(VIEW_H - 24, p.y));
  }

  updateSpawns(dt) {
    this.spawnT -= dt;
    if (this.spawnT <= 0) {
      this.spawnT = waveSpawnInterval(this.wave) * this.rng.range(0.8, 1.25);
      // While the Maw hunts, the trench still sends a few hunters in.
      const cap = this.boss ? 4 : Math.min(6 + this.wave, 15);
      if (this.enemies.length < cap) {
        const table = spawnTable(this.wave);
        this.spawnEnemy(table[Math.floor(this.rng.next() * table.length)]);
      }
    }
    this.pearlT -= dt;
    if (this.pearlT <= 0) {
      this.pearlT = this.rng.range(0.9, 1.5);
      const gold = this.rng.next() < 0.1;
      if (this.pearls.length < 9) this.spawnPearl(gold);
    }
    this.powerupT -= dt;
    if (this.powerupT <= 0) {
      this.powerupT = this.rng.range(12, 17);
      if (this.powerups.length < 2) this.spawnPowerup();
    }
  }

  updatePearls(dt) {
    const p = this.player;
    for (let i = this.pearls.length - 1; i >= 0; i--) {
      const pearl = this.pearls[i];
      pearl.t += dt;
      pearl.x += pearl.vx * dt;
      if (pearl.x < 30 || pearl.x > VIEW_W - 30) pearl.vx *= -1;
      // Magnet lure pulls pearls in.
      if (this.magnetT > 0) {
        const d = dist(p.x, p.y, pearl.x, pearl.y);
        if (d < 280 && d > 1) {
          pearl.x += ((p.x - pearl.x) / d) * 340 * dt;
          pearl.y += ((p.y - pearl.y) / d) * 340 * dt;
        }
      }
      const d = dist(p.x, p.y, pearl.x, pearl.y);
      if (d < PLAYER_R + pearl.r + 8) {
        this.pearls.splice(i, 1);
        this.combo = Math.min(this.combo + 1, MAX_COMBO);
        this.comboTimer = COMBO_WINDOW_S;
        this.maxCombo = Math.max(this.maxCombo, this.combo);
        this.pearlsEaten += 1;
        this.wavePearls += 1;
        if (pearl.kind === 'gold') {
          this.goldEaten += 1;
          this.addScore(GOLD_PEARL_SCORE, pearl.x, pearl.y - 18, 'GOLD PEARL');
          this.burst(pearl.x, pearl.y, '#ffd34d', 16, 200);
          this.sounds?.gold();
        } else {
          this.addScore(PEARL_SCORE, pearl.x, pearl.y - 18, this.combo > 1 ? `PEARL x${this.combo}` : 'PEARL');
          this.burst(pearl.x, pearl.y, '#bfe8ff', 10, 150);
          this.sounds?.collect(this.combo);
        }
      }
    }
  }

  updatePowerups(dt) {
    const p = this.player;
    for (let i = this.powerups.length - 1; i >= 0; i--) {
      const up = this.powerups[i];
      up.t += dt;
      if (up.t > 14) {
        this.powerups.splice(i, 1);
        continue;
      }
      const d = dist(p.x, p.y, up.x, up.y);
      if (d < PLAYER_R + up.r + 6) {
        this.powerups.splice(i, 1);
        this.powerupsTaken += 1;
        this.powerupCounts[up.kind] += 1;
        this.applyPowerup(up);
      }
    }
  }

  applyPowerup(up) {
    const p = this.player;
    const def = POWERUPS.find((x) => x.kind === up.kind);
    this.addScore(def.score, up.x, up.y - 22, def.name);
    this.burst(up.x, up.y, '#ffd34d', 18, 200);
    this.sounds?.powerup();
    if (up.kind === 'sunshard') {
      this.sparks = Math.min(MAX_SPARKS, this.sparks + 1);
      this.addPopup(p.x, p.y - 40, '+1 SPARK', '#ffd34d', 18);
    } else if (up.kind === 'shield') {
      this.shield = true;
    } else if (up.kind === 'magnet') {
      this.magnetT = 8;
    } else if (up.kind === 'double') {
      this.doubleT = 10;
    } else if (up.kind === 'heart') {
      this.lives = Math.min(5, this.lives + 1);
      this.addPopup(p.x, p.y - 40, '+1 LIFE', '#ff7ad9', 20);
    }
  }

  // Enemy touch circles: eels and rays are long, so they collide on several
  // points along the body instead of one generous circle.
  enemyHitCircles(e) {
    if (e.kind === 'eel') {
      const pts = [];
      for (let k = 0; k < 3; k++) {
        const bx = e.x + k * 42;
        const by = e.baseY + Math.sin(e.t * 2.4 + k * 1.1) * e.amp * 0.55;
        pts.push({ x: bx, y: by, r: 13 });
      }
      return pts;
    }
    if (e.kind === 'ray') {
      return [
        { x: e.x, y: e.y, r: 24 },
        { x: e.x + 34 * -e.sweepDir, y: e.y, r: 18 },
      ];
    }
    return [{ x: e.x, y: e.y, r: e.r }];
  }

  updateEnemies(dt) {
    const p = this.player;
    const dashing = p.dashT > 0;
    for (let i = this.enemies.length - 1; i >= 0; i--) {
      const e = this.enemies[i];
      e.t += dt;
      if (e.flashT > 0) e.flashT -= dt;
      if (e.kind === 'mine') {
        e.x += e.vx * dt;
        e.y += Math.sin(e.t * 1.4 + e.phase) * 14 * dt;
      } else if (e.kind === 'jelly') {
        e.x += e.vx * dt;
        e.y = e.baseY + Math.sin(e.t * 1.8 + e.phase) * e.amp;
      } else if (e.kind === 'eel') {
        e.x += e.vx * dt;
        e.y = e.baseY + Math.sin(e.t * 2.4 + e.phase) * e.amp;
      } else if (e.kind === 'hound') {
        const dx = p.x - e.x;
        const dy = p.y - e.y;
        const d = Math.hypot(dx, dy) || 1;
        e.vx += ((dx / d) * e.speed - e.vx) * Math.min(1, dt * 1.6);
        e.vy += ((dy / d) * e.speed - e.vy) * Math.min(1, dt * 1.6);
        e.x += e.vx * dt;
        e.y += e.vy * dt;
      } else if (e.kind === 'ray') {
        if (e.state === 'warn') {
          e.warnT -= dt;
          if (e.warnT <= 0) {
            e.state = 'sweep';
            e.vx = e.sweepDir * e.speed;
            this.rayWarned = true;
          }
        } else {
          e.x += e.vx * dt;
        }
      }
      // Off the far edge: gone (rays and eels exit left, hounds may wander).
      if (e.x < -140 || e.x > VIEW_W + 200 || e.y < 40 || e.y > VIEW_H + 140) {
        if (e.kind === 'hound' && e.x > -140 && e.x < VIEW_W + 200) {
          // Hounds that wander off top/bottom re-enter from a side.
          e.x = e.vx > 0 ? -40 : VIEW_W + 40;
          e.y = this.rng.range(140, VIEW_H - 80);
          continue;
        }
        this.enemies.splice(i, 1);
        continue;
      }
      // Dash through an enemy: shatter it. Anything else touching it hurts.
      const circles = this.enemyHitCircles(e);
      let hit = false;
      for (const c of circles) {
        if (dist(p.x, p.y, c.x, c.y) < PLAYER_R + c.r - 2) { hit = true; break; }
      }
      if (hit) {
        if (dashing) {
          this.shatterEnemy(i, e);
          continue;
        }
        if (this.hurtPlayer(e.x, e.y)) {
          // A hit destroys the thing that hit you, so one mistake is one life.
          this.enemies.splice(i, 1);
          continue;
        }
        if (p.invulnT > 0.5) {
          // Shield ate it (or invulnerable): the enemy still pops.
          this.enemies.splice(i, 1);
          continue;
        }
      }
      // Near miss: close, uncounted, and not touching.
      const near = dist(p.x, p.y, e.x, e.y);
      if (!e.countedNear && near < PLAYER_R + e.r + NEAR_MISS_R && near > PLAYER_R + e.r) {
        e.countedNear = true;
        this.nearMisses += 1;
        this.score += NEAR_MISS_SCORE * (this.doubleT > 0 ? 2 : 1);
        this.addPopup(p.x, p.y - 30, `CLOSE +${NEAR_MISS_SCORE}`, '#9fc4de', 16);
        this.sounds?.nearMiss();
      }
    }
  }

  shatterEnemy(index, e) {
    const def = BESTIARY_BY_KIND[e.kind];
    this.enemies.splice(index, 1);
    this.shattered += 1;
    this.byType[e.kind].shattered += 1;
    this.burst(e.x, e.y, '#ff9d2e', 22, 240);
    this.burst(e.x, e.y, '#eaf6ff', 10, 180);
    this.addScore(def.score, e.x, e.y - 24, `SHATTER ${def.name}`);
    this.sounds?.shatter();
  }

  updateBoss(dt, sounds) {
    const b = this.boss;
    if (!b) return;
    const p = this.player;
    b.t += dt;
    if (b.flashT > 0) b.flashT -= dt;
    // The Maw swims in from the right, then hunts slowly with a sine wobble.
    if (!b.seen) {
      b.x -= 130 * dt;
      if (b.x < VIEW_W - 190) {
        b.seen = true;
        sounds?.bossRoar();
      }
    } else {
      const dx = p.x - b.x;
      const dy = p.y - b.y;
      const d = Math.hypot(dx, dy) || 1;
      b.x += ((dx / d) * b.speed + Math.sin(b.t * 0.9) * 30) * dt;
      b.y += ((dy / d) * b.speed * 0.6 + Math.cos(b.t * 1.3) * 46) * dt;
      b.y = Math.max(150, Math.min(VIEW_H - 120, b.y));
    }
    // Dash into the Maw to wound it; any other touch costs a life.
    if (dist(p.x, p.y, b.x, b.y) < PLAYER_R + b.r - 8) {
      if (p.dashT > 0) {
        b.hp -= 1;
        b.flashT = 0.3;
        p.invulnT = Math.max(p.invulnT, 0.5);
        this.burst(b.x - 40, b.y, '#ff5a4d', 26, 280);
        this.addPopup(b.x - 60, b.y - 80, `MAW HIT ${b.maxHp - b.hp}/${b.maxHp}`, '#ff5a4d', 22);
        this.score += 250;
        sounds?.shatter();
        if (b.hp <= 0) {
          this.burst(b.x, b.y, '#ffd34d', 60, 380);
          this.burst(b.x, b.y, '#ff5a4d', 40, 320);
          this.score += BOSS_KILL_SCORE;
          this.addPopup(b.x, b.y - 90, `MAW SLAIN +${BOSS_KILL_SCORE}`, '#ffd34d', 30);
          this.bossesBeaten += 1;
          this.byType.maw.shattered += 1;
          this.boss = null;
          this.shake = 18;
          sounds?.waveClear();
        }
      } else {
        this.hurtPlayer(b.x, b.y);
      }
    }
    // Near miss on the Maw pays too.
    const near = dist(p.x, p.y, b.x, b.y);
    if (!b.countedNear && near < PLAYER_R + b.r + NEAR_MISS_R && near > PLAYER_R + b.r) {
      b.countedNear = true;
      this.nearMisses += 1;
      this.score += NEAR_MISS_SCORE;
      this.addPopup(p.x, p.y - 30, `CLOSE +${NEAR_MISS_SCORE}`, '#9fc4de', 16);
    }
  }

  updateParticles(dt) {
    for (let i = this.particles.length - 1; i >= 0; i--) {
      const pt = this.particles[i];
      pt.life -= dt;
      if (pt.life <= 0) {
        this.particles.splice(i, 1);
        continue;
      }
      pt.x += pt.vx * dt;
      pt.y += pt.vy * dt;
      pt.vx *= 0.96;
      pt.vy *= 0.96;
    }
  }

  updatePopups(dt) {
    for (let i = this.popups.length - 1; i >= 0; i--) {
      const pop = this.popups[i];
      pop.life -= dt;
      pop.y -= 34 * dt;
      if (pop.life <= 0) this.popups.splice(i, 1);
    }
  }

  updateScenery(dt) {
    for (const b of this.bubbles) {
      b.y -= b.speed * dt;
      b.x += Math.sin(this.time * 1.5 + b.y * 0.05) * 8 * dt;
      if (b.y < 70) {
        b.y = VIEW_H + 10;
        b.x = this.rng.range(0, VIEW_W);
      }
    }
    for (const pl of this.plankton) {
      pl.x -= pl.drift * dt;
      pl.tw += dt;
      if (pl.x < -4) {
        pl.x = VIEW_W + 4;
        pl.y = this.rng.range(70, VIEW_H);
      }
    }
  }

  // The nearest live threat, for the warning label. Distance in metres:
  // 10 px reads as 1 m of trench, so the label's number means something.
  nearestThreat() {
    const p = this.player;
    let best = null;
    let bestD = Infinity;
    const consider = (x, y, kind) => {
      const d = dist(p.x, p.y, x, y);
      if (d < bestD) {
        bestD = d;
        best = { x, y, kind, d };
      }
    };
    for (const e of this.enemies) consider(e.x, e.y, e.kind);
    if (this.boss) consider(this.boss.x, this.boss.y, 'maw');
    if (!best) return null;
    const def = BESTIARY_BY_KIND[best.kind];
    return {
      ...best,
      name: def.name,
      verb: def.verb,
      metres: Math.max(1, Math.round(bestD / 10)),
    };
  }

  // Dive-log rows for the game-over screen and the codex.
  diveLog() {
    return [
      { label: 'PEARLS', value: String(this.pearlsEaten) },
      { label: 'GOLD PEARLS', value: String(this.goldEaten) },
      { label: 'SHATTERED', value: String(this.shattered) },
      { label: 'NEAR MISSES', value: String(this.nearMisses) },
      { label: 'DASHES', value: String(this.dashes) },
      { label: 'POWER-UPS', value: String(this.powerupsTaken) },
      { label: 'MAX COMBO', value: `x${Math.max(1, this.maxCombo)}` },
      { label: 'WAVES CLEARED', value: String(this.wavesCleared) },
      { label: 'MAWS SLAIN', value: String(this.bossesBeaten) },
      { label: 'TIME', value: this.formatTime(this.time) },
    ];
  }

  formatTime(t) {
    const m = Math.floor(t / 60);
    const s = Math.floor(t % 60);
    return `${String(m).padStart(2, '0')}:${String(s).padStart(2, '0')}`;
  }
}
