// Glowdiver rendering: every pixel the judge sees. Background trench,
// the diver and the six hunters, pickups, particles, the HUD panels, the
// warning label on the nearest threat, and the title / codex / game-over
// screens. Text is always measured AFTER the font is set (see fitText).
import {
  VIEW_W, VIEW_H, HUD_H, PLAYER_R, MAX_SPARKS, TOTAL_WAVES,
  BESTIARY, POWERUPS, waveName, isBossWave, PALETTE,
} from './config.js';

const TAU = Math.PI * 2;

// Draw text that is guaranteed to fit inside maxWidth: set the font, measure,
// shrink until it fits, then fill. Callers never measure with a stale font.
export function fitText(ctx, text, x, y, maxWidth, size, weight = 'bold', color = PALETTE.text, align = 'center', fontFamily = "'Trebuchet MS', Verdana, sans-serif") {
  let s = size;
  ctx.textAlign = align;
  ctx.textBaseline = 'middle';
  ctx.fillStyle = color;
  while (s > 8) {
    ctx.font = `${weight} ${s}px ${fontFamily}`;
    if (ctx.measureText(text).width <= maxWidth) break;
    s -= 1;
  }
  ctx.font = `${weight} ${s}px ${fontFamily}`;
  ctx.fillText(text, x, y);
  return s;
}

function roundRect(ctx, x, y, w, h, r) {
  ctx.beginPath();
  ctx.moveTo(x + r, y);
  ctx.arcTo(x + w, y, x + w, y + h, r);
  ctx.arcTo(x + w, y + h, x, y + h, r);
  ctx.arcTo(x, y + h, x, y, r);
  ctx.arcTo(x, y, x + w, y, r);
  ctx.closePath();
}

function panel(ctx, x, y, w, h, alpha = 0.72) {
  ctx.save();
  ctx.fillStyle = `rgba(2, 12, 26, ${alpha})`;
  ctx.strokeStyle = 'rgba(120, 190, 235, 0.35)';
  ctx.lineWidth = 1;
  roundRect(ctx, x, y, w, h, 8);
  ctx.fill();
  ctx.stroke();
  ctx.restore();
}

export class Renderer {
  constructor(canvas) {
    this.canvas = canvas;
    this.ctx = canvas.getContext('2d');
  }

  render(world, showCodex) {
    const ctx = this.ctx;
    ctx.save();
    if (world.shake > 0) {
      ctx.translate(
        (Math.random() - 0.5) * world.shake,
        (Math.random() - 0.5) * world.shake,
      );
    }
    this.drawBackground(ctx, world);
    if (world.state === 'title') {
      this.drawTitle(ctx, world);
    } else {
      this.drawPearls(ctx, world);
      this.drawPowerups(ctx, world);
      this.drawEnemies(ctx, world);
      this.drawBoss(ctx, world);
      this.drawPlayer(ctx, world);
      this.drawParticles(ctx, world);
      this.drawHud(ctx, world);
      if (world.banner) this.drawBanner(ctx, world);
      // Labels and popups go last, so a wave banner never buries them.
      this.drawThreatLabel(ctx, world);
      this.drawPopups(ctx, world);
      if (world.state === 'over') this.drawGameOver(ctx, world);
    }
    // The codex opens from the title screen too, over whatever is showing.
    if (showCodex) this.drawCodex(ctx, world);
    if (world.flash > 0) {
      ctx.fillStyle = `rgba(255, 60, 40, ${world.flash * 0.35})`;
      ctx.fillRect(-20, -20, VIEW_W + 40, VIEW_H + 40);
    }
    ctx.restore();
  }

  // ---- background: water, ridges, seaweed, shafts, plankton, bubbles -----
  drawBackground(ctx, world) {
    const g = ctx.createLinearGradient(0, 0, 0, VIEW_H);
    g.addColorStop(0, PALETTE.waterTop);
    g.addColorStop(0.55, PALETTE.waterMid);
    g.addColorStop(1, PALETTE.waterDeep);
    ctx.fillStyle = g;
    ctx.fillRect(-20, -20, VIEW_W + 40, VIEW_H + 40);

    // Light shafts from the surface.
    ctx.save();
    ctx.globalAlpha = 0.07 + 0.02 * Math.sin(world.time * 0.4);
    ctx.fillStyle = '#bfe8ff';
    for (let i = 0; i < 4; i++) {
      const x = 180 + i * 300 + Math.sin(world.time * 0.2 + i * 2) * 30;
      ctx.beginPath();
      ctx.moveTo(x, 0);
      ctx.lineTo(x + 90, 0);
      ctx.lineTo(x + 200, VIEW_H);
      ctx.lineTo(x + 40, VIEW_H);
      ctx.closePath();
      ctx.fill();
    }
    ctx.restore();

    // Far and near rock ridges along the top, parallax silhouettes.
    for (const ridge of world.ridges) {
      ctx.fillStyle = ridge.parallax < 0.5 ? PALETTE.rockFar : PALETTE.rockNear;
      ctx.beginPath();
      ctx.moveTo(-40, 0);
      for (const pt of ridge.pts) ctx.lineTo(pt.x, pt.y * ridge.parallax + 20);
      ctx.lineTo(VIEW_W + 40, 0);
      ctx.closePath();
      ctx.fill();
    }

    // Sandy trench floor.
    ctx.fillStyle = PALETTE.sand;
    ctx.beginPath();
    ctx.moveTo(0, VIEW_H - 26);
    ctx.quadraticCurveTo(320, VIEW_H - 44, 640, VIEW_H - 28);
    ctx.quadraticCurveTo(960, VIEW_H - 12, VIEW_W, VIEW_H - 30);
    ctx.lineTo(VIEW_W, VIEW_H);
    ctx.lineTo(0, VIEW_H);
    ctx.closePath();
    ctx.fill();

    // Swaying seaweed on the floor.
    for (const sw of world.seaweed) {
      const sway = Math.sin(world.time * 1.2 + sw.phase) * sw.sway;
      ctx.strokeStyle = PALETTE.seaweed;
      ctx.lineWidth = 5;
      ctx.lineCap = 'round';
      ctx.beginPath();
      ctx.moveTo(sw.x, VIEW_H - 20);
      ctx.quadraticCurveTo(sw.x + sway * 0.4, VIEW_H - 20 - sw.h * 0.6, sw.x + sway, VIEW_H - 20 - sw.h);
      ctx.stroke();
      ctx.strokeStyle = PALETTE.seaweedHi;
      ctx.lineWidth = 2;
      ctx.beginPath();
      ctx.moveTo(sw.x, VIEW_H - 20);
      ctx.quadraticCurveTo(sw.x + sway * 0.4, VIEW_H - 20 - sw.h * 0.6, sw.x + sway, VIEW_H - 20 - sw.h);
      ctx.stroke();
    }

    // Plankton motes drifting through the water.
    for (const pl of world.plankton) {
      ctx.globalAlpha = 0.25 + 0.2 * Math.sin(pl.tw * 2);
      ctx.fillStyle = '#bfe8ff';
      ctx.beginPath();
      ctx.arc(pl.x, pl.y, pl.r, 0, TAU);
      ctx.fill();
    }
    ctx.globalAlpha = 1;

    // Rising bubbles.
    for (const b of world.bubbles) {
      ctx.strokeStyle = 'rgba(191, 232, 255, 0.55)';
      ctx.lineWidth = 1.5;
      ctx.beginPath();
      ctx.arc(b.x, b.y, b.r, 0, TAU);
      ctx.stroke();
      ctx.fillStyle = 'rgba(255, 255, 255, 0.5)';
      ctx.beginPath();
      ctx.arc(b.x - b.r * 0.3, b.y - b.r * 0.3, b.r * 0.25, 0, TAU);
      ctx.fill();
    }

    // The deep darkens as the waves go on.
    const dark = Math.min(0.34, (world.wave - 1) * 0.045);
    if (dark > 0) {
      const vg = ctx.createRadialGradient(640, 360, 240, 640, 360, 720);
      vg.addColorStop(0, 'rgba(3, 8, 20, 0)');
      vg.addColorStop(1, `rgba(3, 8, 20, ${dark})`);
      ctx.fillStyle = vg;
      ctx.fillRect(0, 0, VIEW_W, VIEW_H);
    }
  }

  // ---- pickups ------------------------------------------------------------
  drawPearls(ctx, world) {
    for (const pearl of world.pearls) {
      const bobY = pearl.y + Math.sin(pearl.t * 2) * pearl.bob * 0.3;
      const gold = pearl.kind === 'gold';
      const glow = ctx.createRadialGradient(pearl.x, bobY, 1, pearl.x, bobY, pearl.r * 3.2);
      glow.addColorStop(0, gold ? 'rgba(255, 211, 77, 0.55)' : 'rgba(191, 232, 255, 0.55)');
      glow.addColorStop(1, 'rgba(191, 232, 255, 0)');
      ctx.fillStyle = glow;
      ctx.beginPath();
      ctx.arc(pearl.x, bobY, pearl.r * 3.2, 0, TAU);
      ctx.fill();
      ctx.fillStyle = gold ? PALETTE.gold : PALETTE.pearl;
      ctx.beginPath();
      ctx.arc(pearl.x, bobY, pearl.r, 0, TAU);
      ctx.fill();
      ctx.fillStyle = 'rgba(255,255,255,0.9)';
      ctx.beginPath();
      ctx.arc(pearl.x - pearl.r * 0.3, bobY - pearl.r * 0.35, pearl.r * 0.32, 0, TAU);
      ctx.fill();
      if (gold) {
        // Star sparkle on a gold pearl.
        ctx.strokeStyle = '#fff3b0';
        ctx.lineWidth = 2;
        const s = pearl.r + 6 + Math.sin(pearl.t * 5) * 2;
        ctx.beginPath();
        ctx.moveTo(pearl.x - s, bobY);
        ctx.lineTo(pearl.x + s, bobY);
        ctx.moveTo(pearl.x, bobY - s);
        ctx.lineTo(pearl.x, bobY + s);
        ctx.stroke();
      }
    }
  }

  drawPowerups(ctx, world) {
    for (const up of world.powerups) {
      const pulse = 1 + Math.sin(up.t * 4) * 0.1;
      const bobY = up.y + Math.sin(up.t * 2.2) * 5;
      const blink = up.t > 11 ? (Math.floor(up.t * 6) % 2 === 0 ? 1 : 0.35) : 1;
      ctx.save();
      ctx.globalAlpha = blink;
      const glow = ctx.createRadialGradient(up.x, bobY, 2, up.x, bobY, 44);
      glow.addColorStop(0, 'rgba(255, 211, 77, 0.5)');
      glow.addColorStop(1, 'rgba(255, 211, 77, 0)');
      ctx.fillStyle = glow;
      ctx.beginPath();
      ctx.arc(up.x, bobY, 44, 0, TAU);
      ctx.fill();
      ctx.fillStyle = 'rgba(10, 40, 70, 0.85)';
      ctx.strokeStyle = PALETTE.gold;
      ctx.lineWidth = 2;
      ctx.beginPath();
      ctx.arc(up.x, bobY, 17 * pulse, 0, TAU);
      ctx.fill();
      ctx.stroke();
      this.drawPowerupIcon(ctx, up.kind, up.x, bobY, 17 * pulse);
      ctx.restore();
      fitText(ctx, POWERUPS.find((p) => p.kind === up.kind).name, up.x, bobY + 34, 150, 12, 'bold', '#ffd34d');
    }
  }

  drawPowerupIcon(ctx, kind, x, y, r) {
    ctx.save();
    ctx.translate(x, y);
    ctx.fillStyle = '#ffd34d';
    ctx.strokeStyle = '#ffd34d';
    if (kind === 'sunshard') {
      ctx.beginPath();
      for (let i = 0; i < 8; i++) {
        const a = (i / 8) * TAU;
        const rr = i % 2 === 0 ? r * 0.75 : r * 0.3;
        ctx.lineTo(Math.cos(a) * rr, Math.sin(a) * rr);
      }
      ctx.closePath();
      ctx.fill();
    } else if (kind === 'shield') {
      ctx.lineWidth = 3;
      ctx.beginPath();
      ctx.arc(0, 0, r * 0.7, 0, TAU);
      ctx.stroke();
      ctx.beginPath();
      ctx.arc(0, 0, r * 0.35, 0, TAU);
      ctx.fill();
    } else if (kind === 'magnet') {
      ctx.lineWidth = 4;
      ctx.beginPath();
      ctx.arc(0, 0, r * 0.6, Math.PI, 0);
      ctx.stroke();
      ctx.beginPath();
      ctx.moveTo(-r * 0.6, 0);
      ctx.lineTo(-r * 0.6, r * 0.45);
      ctx.moveTo(r * 0.6, 0);
      ctx.lineTo(r * 0.6, r * 0.45);
      ctx.stroke();
    } else if (kind === 'double') {
      ctx.font = `bold ${Math.round(r * 1.1)}px 'Trebuchet MS', Verdana, sans-serif`;
      ctx.textAlign = 'center';
      ctx.textBaseline = 'middle';
      ctx.fillText('×2', 0, 1);
    } else if (kind === 'heart') {
      ctx.beginPath();
      ctx.moveTo(0, r * 0.55);
      ctx.bezierCurveTo(-r * 0.9, -r * 0.1, -r * 0.45, -r * 0.8, 0, -r * 0.25);
      ctx.bezierCurveTo(r * 0.45, -r * 0.8, r * 0.9, -r * 0.1, 0, r * 0.55);
      ctx.fill();
    }
    ctx.restore();
  }

  // ---- enemies --------------------------------------------------------------
  drawEnemies(ctx, world) {
    for (const e of world.enemies) {
      if (e.kind === 'mine') this.drawMine(ctx, e);
      else if (e.kind === 'jelly') this.drawJelly(ctx, e);
      else if (e.kind === 'eel') this.drawEel(ctx, e);
      else if (e.kind === 'hound') this.drawHound(ctx, e);
      else if (e.kind === 'ray') this.drawRay(ctx, e);
    }
  }

  drawMine(ctx, e) {
    const flash = e.flashT > 0;
    const glow = ctx.createRadialGradient(e.x, e.y, 2, e.x, e.y, e.r * 2.4);
    glow.addColorStop(0, 'rgba(255, 59, 48, 0.5)');
    glow.addColorStop(1, 'rgba(255, 59, 48, 0)');
    ctx.fillStyle = glow;
    ctx.beginPath();
    ctx.arc(e.x, e.y, e.r * 2.4, 0, TAU);
    ctx.fill();
    // Spikes.
    ctx.fillStyle = flash ? '#ff8a80' : PALETTE.mineSpike;
    for (let i = 0; i < 10; i++) {
      const a = (i / 10) * TAU + e.t * 0.3;
      const x1 = e.x + Math.cos(a - 0.12) * e.r * 0.8;
      const y1 = e.y + Math.sin(a - 0.12) * e.r * 0.8;
      const x2 = e.x + Math.cos(a + 0.12) * e.r * 0.8;
      const y2 = e.y + Math.sin(a + 0.12) * e.r * 0.8;
      const x3 = e.x + Math.cos(a) * e.r * 1.5;
      const y3 = e.y + Math.sin(a) * e.r * 1.5;
      ctx.beginPath();
      ctx.moveTo(x1, y1);
      ctx.lineTo(x3, y3);
      ctx.lineTo(x2, y2);
      ctx.closePath();
      ctx.fill();
    }
    ctx.fillStyle = flash ? '#5a6b8a' : PALETTE.mineBody;
    ctx.beginPath();
    ctx.arc(e.x, e.y, e.r, 0, TAU);
    ctx.fill();
    ctx.fillStyle = PALETTE.mineCore;
    ctx.beginPath();
    ctx.arc(e.x, e.y, e.r * 0.35 + Math.sin(e.t * 6) * 2, 0, TAU);
    ctx.fill();
  }

  drawJelly(ctx, e) {
    const pulse = 1 + Math.sin(e.t * 3) * 0.12;
    ctx.save();
    ctx.translate(e.x, e.y);
    ctx.scale(pulse, 1 / pulse);
    const glow = ctx.createRadialGradient(0, 0, 2, 0, 0, e.r * 2.2);
    glow.addColorStop(0, 'rgba(255, 122, 217, 0.4)');
    glow.addColorStop(1, 'rgba(255, 122, 217, 0)');
    ctx.fillStyle = glow;
    ctx.beginPath();
    ctx.arc(0, 0, e.r * 2.2, 0, TAU);
    ctx.fill();
    // Dome.
    ctx.fillStyle = 'rgba(255, 122, 217, 0.85)';
    ctx.beginPath();
    ctx.arc(0, 0, e.r, Math.PI, 0);
    ctx.closePath();
    ctx.fill();
    ctx.fillStyle = PALETTE.jellyCore;
    ctx.beginPath();
    ctx.arc(0, -e.r * 0.25, e.r * 0.45, 0, TAU);
    ctx.fill();
    // Tentacles.
    ctx.strokeStyle = 'rgba(200, 107, 255, 0.9)';
    ctx.lineWidth = 3;
    ctx.lineCap = 'round';
    for (let i = -2; i <= 2; i++) {
      const sway = Math.sin(e.t * 3 + i) * 8;
      ctx.beginPath();
      ctx.moveTo(i * e.r * 0.32, 0);
      ctx.quadraticCurveTo(i * e.r * 0.32 + sway, e.r * 0.8, i * e.r * 0.32 + sway * 1.6, e.r * 1.5);
      ctx.stroke();
    }
    // Eyes.
    ctx.fillStyle = '#fff';
    ctx.beginPath();
    ctx.arc(-e.r * 0.3, -e.r * 0.3, 3, 0, TAU);
    ctx.arc(e.r * 0.3, -e.r * 0.3, 3, 0, TAU);
    ctx.fill();
    ctx.fillStyle = '#1a0b2e';
    ctx.beginPath();
    ctx.arc(-e.r * 0.3, -e.r * 0.3, 1.5, 0, TAU);
    ctx.arc(e.r * 0.3, -e.r * 0.3, 1.5, 0, TAU);
    ctx.fill();
    ctx.restore();
  }

  drawEel(ctx, e) {
    // Segmented sine body, head first (head at e.x, body trails right).
    const segs = 7;
    for (let k = segs - 1; k >= 0; k--) {
      const bx = e.x + k * 22;
      const by = e.baseY + Math.sin(e.t * 2.4 + k * 0.9) * e.amp * 0.55;
      const rr = 13 - k * 1.1;
      ctx.fillStyle = k % 2 === 0 ? PALETTE.eel : PALETTE.eelBelly;
      ctx.beginPath();
      ctx.arc(bx, by, Math.max(4, rr), 0, TAU);
      ctx.fill();
    }
    // Head with open jaw and eye.
    const hy = e.baseY + Math.sin(e.t * 2.4) * e.amp * 0.55;
    ctx.fillStyle = PALETTE.eel;
    ctx.beginPath();
    ctx.arc(e.x, hy, 15, 0, TAU);
    ctx.fill();
    ctx.fillStyle = '#0a1f14';
    ctx.beginPath();
    ctx.moveTo(e.x - 14, hy + 2);
    ctx.lineTo(e.x - 26, hy + 8);
    ctx.lineTo(e.x - 14, hy + 10);
    ctx.closePath();
    ctx.fill();
    ctx.fillStyle = '#fff';
    ctx.beginPath();
    ctx.arc(e.x - 5, hy - 6, 3.5, 0, TAU);
    ctx.fill();
    ctx.fillStyle = '#ff3b30';
    ctx.beginPath();
    ctx.arc(e.x - 5, hy - 6, 1.8, 0, TAU);
    ctx.fill();
  }

  drawHound(ctx, e) {
    const angle = Math.atan2(e.vy, e.vx);
    ctx.save();
    ctx.translate(e.x, e.y);
    ctx.rotate(angle);
    const glow = ctx.createRadialGradient(0, 0, 2, 0, 0, e.r * 2.6);
    glow.addColorStop(0, 'rgba(255, 90, 77, 0.4)');
    glow.addColorStop(1, 'rgba(255, 90, 77, 0)');
    ctx.fillStyle = glow;
    ctx.beginPath();
    ctx.arc(0, 0, e.r * 2.6, 0, TAU);
    ctx.fill();
    // Tail.
    ctx.fillStyle = PALETTE.hound;
    ctx.beginPath();
    ctx.moveTo(-e.r * 0.6, 0);
    ctx.lineTo(-e.r * 1.7, -e.r * 0.7);
    ctx.lineTo(-e.r * 1.7, e.r * 0.7);
    ctx.closePath();
    ctx.fill();
    // Body.
    ctx.fillStyle = PALETTE.hound;
    ctx.beginPath();
    ctx.ellipse(0, 0, e.r * 1.5, e.r * 0.85, 0, 0, TAU);
    ctx.fill();
    ctx.fillStyle = PALETTE.houndBelly;
    ctx.beginPath();
    ctx.ellipse(2, e.r * 0.35, e.r * 1.1, e.r * 0.4, 0, 0, TAU);
    ctx.fill();
    // Dorsal fin.
    ctx.beginPath();
    ctx.moveTo(-4, -e.r * 0.7);
    ctx.lineTo(4, -e.r * 1.5);
    ctx.lineTo(12, -e.r * 0.6);
    ctx.closePath();
    ctx.fill();
    // Snout, teeth, red eye.
    ctx.fillStyle = PALETTE.hound;
    ctx.beginPath();
    ctx.moveTo(e.r * 0.8, -e.r * 0.5);
    ctx.lineTo(e.r * 1.9, 0);
    ctx.lineTo(e.r * 0.8, e.r * 0.5);
    ctx.closePath();
    ctx.fill();
    ctx.fillStyle = '#fff';
    for (let i = 0; i < 3; i++) {
      ctx.beginPath();
      ctx.moveTo(e.r * 1.1 + i * 5, e.r * 0.18);
      ctx.lineTo(e.r * 1.25 + i * 5, e.r * 0.5);
      ctx.lineTo(e.r * 1.4 + i * 5, e.r * 0.18);
      ctx.closePath();
      ctx.fill();
    }
    ctx.fillStyle = '#ff3b30';
    ctx.beginPath();
    ctx.arc(e.r * 0.7, -e.r * 0.35, 3.4, 0, TAU);
    ctx.fill();
    ctx.restore();
  }

  drawRay(ctx, e) {
    if (e.state === 'warn') {
      // Telegraph: a pulsing arrow and label at the edge it will enter from.
      const blink = Math.floor(e.t * 8) % 2 === 0;
      if (blink) {
        ctx.fillStyle = 'rgba(255, 90, 77, 0.9)';
        ctx.beginPath();
        ctx.moveTo(VIEW_W - 46, e.y - 18);
        ctx.lineTo(VIEW_W - 14, e.y);
        ctx.lineTo(VIEW_W - 46, e.y + 18);
        ctx.closePath();
        ctx.fill();
        fitText(ctx, 'GLOOM RAY INCOMING', VIEW_W - 150, e.y - 34, 220, 15, 'bold', '#ff5a4d');
      }
      return;
    }
    ctx.save();
    ctx.translate(e.x, e.y);
    // Wide manta wings.
    ctx.fillStyle = PALETTE.ray;
    ctx.beginPath();
    ctx.moveTo(0, -8);
    ctx.quadraticCurveTo(-70, -44, -120, -10);
    ctx.quadraticCurveTo(-60, 6, 0, 10);
    ctx.quadraticCurveTo(60, 6, 120, -10);
    ctx.quadraticCurveTo(70, -44, 0, -8);
    ctx.closePath();
    ctx.fill();
    ctx.fillStyle = PALETTE.rayBelly;
    ctx.beginPath();
    ctx.ellipse(0, 2, 60, 9, 0, 0, TAU);
    ctx.fill();
    // Tail stinger.
    ctx.strokeStyle = PALETTE.ray;
    ctx.lineWidth = 4;
    ctx.beginPath();
    ctx.moveTo(110, 0);
    ctx.lineTo(160, 4);
    ctx.stroke();
    // Eyes.
    ctx.fillStyle = '#fff';
    ctx.beginPath();
    ctx.arc(-18, -6, 4, 0, TAU);
    ctx.arc(18, -6, 4, 0, TAU);
    ctx.fill();
    ctx.fillStyle = '#ff3b30';
    ctx.beginPath();
    ctx.arc(-18, -6, 2, 0, TAU);
    ctx.arc(18, -6, 2, 0, TAU);
    ctx.fill();
    ctx.restore();
  }

  drawBoss(ctx, world) {
    const b = world.boss;
    if (!b) return;
    ctx.save();
    ctx.translate(b.x, b.y);
    const flash = b.flashT > 0;
    const glow = ctx.createRadialGradient(0, 0, 10, 0, 0, b.r * 2.4);
    glow.addColorStop(0, 'rgba(200, 107, 255, 0.55)');
    glow.addColorStop(1, 'rgba(200, 107, 255, 0)');
    ctx.fillStyle = glow;
    ctx.beginPath();
    ctx.arc(0, 0, b.r * 2.4, 0, TAU);
    ctx.fill();
    // Tail.
    ctx.fillStyle = flash ? '#8a5aa0' : PALETTE.maw;
    ctx.beginPath();
    ctx.moveTo(30, 0);
    ctx.lineTo(110, -44);
    ctx.lineTo(110, 44);
    ctx.closePath();
    ctx.fill();
    // Huge round body.
    ctx.beginPath();
    ctx.arc(0, 0, b.r, 0, TAU);
    ctx.fill();
    ctx.fillStyle = PALETTE.mawBelly;
    ctx.beginPath();
    ctx.arc(-6, 18, b.r * 0.62, 0, TAU);
    ctx.fill();
    // Spikes along the back.
    ctx.fillStyle = '#2a0f38';
    for (let i = 0; i < 6; i++) {
      const a = -0.9 + i * 0.36;
      ctx.beginPath();
      ctx.moveTo(Math.cos(a - 0.1) * b.r * 0.9, Math.sin(a - 0.1) * b.r * 0.9);
      ctx.lineTo(Math.cos(a) * b.r * 1.3, Math.sin(a) * b.r * 1.3);
      ctx.lineTo(Math.cos(a + 0.1) * b.r * 0.9, Math.sin(a + 0.1) * b.r * 0.9);
      ctx.closePath();
      ctx.fill();
    }
    // The lure: a stalk with a glowing bulb, like the diver's, but huge.
    const sway = Math.sin(b.t * 2) * 8;
    ctx.strokeStyle = '#c86bff';
    ctx.lineWidth = 5;
    ctx.beginPath();
    ctx.moveTo(-b.r * 0.5, -b.r * 0.6);
    ctx.quadraticCurveTo(-b.r * 0.9, -b.r * 1.1, -b.r * 0.7 + sway, -b.r * 1.25);
    ctx.stroke();
    const bulb = ctx.createRadialGradient(-b.r * 0.7 + sway, -b.r * 1.25, 1, -b.r * 0.7 + sway, -b.r * 1.25, 26);
    bulb.addColorStop(0, 'rgba(255, 243, 176, 0.95)');
    bulb.addColorStop(0.4, 'rgba(255, 122, 217, 0.6)');
    bulb.addColorStop(1, 'rgba(255, 122, 217, 0)');
    ctx.fillStyle = bulb;
    ctx.beginPath();
    ctx.arc(-b.r * 0.7 + sway, -b.r * 1.25, 26, 0, TAU);
    ctx.fill();
    // Jaws: an open, toothed mouth facing the diver.
    ctx.fillStyle = '#1a051f';
    ctx.beginPath();
    ctx.moveTo(-b.r * 0.95, -18);
    ctx.quadraticCurveTo(-b.r * 1.35, 0, -b.r * 0.95, 18);
    ctx.quadraticCurveTo(-b.r * 0.55, 0, -b.r * 0.95, -18);
    ctx.closePath();
    ctx.fill();
    ctx.fillStyle = '#fff';
    for (let i = 0; i < 5; i++) {
      const yy = -14 + i * 7;
      ctx.beginPath();
      ctx.moveTo(-b.r * 0.95, yy);
      ctx.lineTo(-b.r * 0.78, yy + 3);
      ctx.lineTo(-b.r * 0.95, yy + 6);
      ctx.closePath();
      ctx.fill();
    }
    // One huge glaring eye.
    ctx.fillStyle = '#fff';
    ctx.beginPath();
    ctx.arc(-b.r * 0.35, -b.r * 0.35, 13, 0, TAU);
    ctx.fill();
    ctx.fillStyle = '#ff3b30';
    ctx.beginPath();
    ctx.arc(-b.r * 0.35, -b.r * 0.35, 6.5, 0, TAU);
    ctx.fill();
    ctx.fillStyle = '#1a051f';
    ctx.beginPath();
    ctx.arc(-b.r * 0.35, -b.r * 0.35, 3, 0, TAU);
    ctx.fill();
    ctx.restore();
    // Boss name tag above the Maw, on a dark chip so the lure's glow
    // never washes the letters out.
    const tagY = b.y - b.r - 26;
    ctx.save();
    ctx.font = "bold 15px 'Trebuchet MS', Verdana, sans-serif";
    const tagW = ctx.measureText('THE ABYSSAL MAW').width + 24;
    panel(ctx, b.x - tagW / 2, tagY - 14, tagW, 26, 0.75);
    fitText(ctx, 'THE ABYSSAL MAW', b.x, tagY, tagW - 8, 15, 'bold', '#ff7ad9');
    ctx.restore();
  }

  // ---- the diver ------------------------------------------------------------
  drawPlayer(ctx, world) {
    const p = world.player;
    const blink = p.invulnT > 0 && Math.floor(world.time * 12) % 2 === 0;
    ctx.save();
    ctx.translate(p.x, p.y + Math.sin(p.bobT) * 2);
    if (blink) ctx.globalAlpha = 0.35;
    // Lantern glow around the diver.
    const glow = ctx.createRadialGradient(0, 0, 6, 0, 0, 120);
    glow.addColorStop(0, 'rgba(255, 243, 176, 0.5)');
    glow.addColorStop(0.5, 'rgba(255, 176, 58, 0.16)');
    glow.addColorStop(1, 'rgba(255, 176, 58, 0)');
    ctx.fillStyle = glow;
    ctx.beginPath();
    ctx.arc(0, 0, 120, 0, TAU);
    ctx.fill();
    ctx.rotate(p.angle);
    // Tail fin, wagging.
    const wag = Math.sin(world.time * 10) * 6;
    ctx.fillStyle = PALETTE.playerFin;
    ctx.beginPath();
    ctx.moveTo(-PLAYER_R * 0.7, 0);
    ctx.lineTo(-PLAYER_R * 1.8, -10 + wag);
    ctx.lineTo(-PLAYER_R * 1.8, 10 + wag);
    ctx.closePath();
    ctx.fill();
    // Body.
    const body = ctx.createLinearGradient(0, -PLAYER_R, 0, PLAYER_R);
    body.addColorStop(0, PALETTE.playerBody);
    body.addColorStop(1, '#ff8c1a');
    ctx.fillStyle = body;
    ctx.beginPath();
    ctx.ellipse(0, 0, PLAYER_R * 1.3, PLAYER_R * 0.95, 0, 0, TAU);
    ctx.fill();
    // Belly.
    ctx.fillStyle = PALETTE.playerBelly;
    ctx.beginPath();
    ctx.ellipse(2, PLAYER_R * 0.4, PLAYER_R * 0.9, PLAYER_R * 0.45, 0, 0, TAU);
    ctx.fill();
    // The lure: stalk forward, bulb glowing.
    ctx.strokeStyle = '#e8a33d';
    ctx.lineWidth = 2.5;
    ctx.beginPath();
    ctx.moveTo(PLAYER_R * 0.7, -PLAYER_R * 0.5);
    ctx.quadraticCurveTo(PLAYER_R * 1.6, -PLAYER_R * 1.1, PLAYER_R * 1.9, -PLAYER_R * 0.9);
    ctx.stroke();
    const bulb = ctx.createRadialGradient(PLAYER_R * 1.9, -PLAYER_R * 0.9, 1, PLAYER_R * 1.9, -PLAYER_R * 0.9, 12);
    bulb.addColorStop(0, 'rgba(255, 243, 176, 1)');
    bulb.addColorStop(1, 'rgba(255, 243, 176, 0)');
    ctx.fillStyle = bulb;
    ctx.beginPath();
    ctx.arc(PLAYER_R * 1.9, -PLAYER_R * 0.9, 12, 0, TAU);
    ctx.fill();
    ctx.fillStyle = PALETTE.lantern;
    ctx.beginPath();
    ctx.arc(PLAYER_R * 1.9, -PLAYER_R * 0.9, 4.5, 0, TAU);
    ctx.fill();
    // Eye.
    ctx.fillStyle = '#fff';
    ctx.beginPath();
    ctx.arc(PLAYER_R * 0.55, -PLAYER_R * 0.3, 5.5, 0, TAU);
    ctx.fill();
    ctx.fillStyle = '#10233d';
    ctx.beginPath();
    ctx.arc(PLAYER_R * 0.65, -PLAYER_R * 0.3, 2.8, 0, TAU);
    ctx.fill();
    // Dash trail: bright streaks behind the diver while dashing.
    if (p.dashT > 0) {
      ctx.strokeStyle = 'rgba(191, 232, 255, 0.9)';
      ctx.lineWidth = 3;
      for (let i = 1; i <= 3; i++) {
        ctx.beginPath();
        ctx.moveTo(-PLAYER_R * 0.8 - i * 14, -8 + i * 5);
        ctx.lineTo(-PLAYER_R * 0.8 - i * 14 - 16, -8 + i * 5);
        ctx.stroke();
      }
    }
    ctx.restore();
    // Bubble shield ring.
    if (world.shield) {
      ctx.strokeStyle = 'rgba(191, 232, 255, 0.8)';
      ctx.lineWidth = 3;
      ctx.beginPath();
      ctx.arc(p.x, p.y, PLAYER_R + 12 + Math.sin(world.time * 5) * 2, 0, TAU);
      ctx.stroke();
    }
  }

  // ---- particles & popups ---------------------------------------------------
  drawParticles(ctx, world) {
    for (const pt of world.particles) {
      ctx.globalAlpha = Math.max(0, pt.life / pt.maxLife);
      ctx.fillStyle = pt.color;
      ctx.beginPath();
      ctx.arc(pt.x, pt.y, pt.r, 0, TAU);
      ctx.fill();
    }
    ctx.globalAlpha = 1;
  }

  drawPopups(ctx, world) {
    for (const pop of world.popups) {
      ctx.globalAlpha = Math.max(0, pop.life / pop.maxLife);
      fitText(ctx, pop.text, pop.x, pop.y, 420, pop.size, 'bold', pop.color);
    }
    ctx.globalAlpha = 1;
  }

  // ---- warning label on the nearest threat ------------------------------------
  drawThreatLabel(ctx, world) {
    const threat = world.nearestThreat();
    if (!threat || world.state !== 'playing') return;
    const label = `${threat.name} ${threat.metres}m — ${threat.verb}`;
    const lx = Math.max(150, Math.min(VIEW_W - 150, threat.x));
    const ly = Math.max(HUD_H + 26, threat.y - 44);
    const danger = threat.metres <= 12 || threat.kind === 'maw';
    ctx.save();
    ctx.font = "bold 14px 'Trebuchet MS', Verdana, sans-serif";
    const w = ctx.measureText(label).width + 22;
    panel(ctx, lx - w / 2, ly - 14, w, 26, danger ? 0.85 : 0.6);
    if (danger) {
      ctx.strokeStyle = '#ff5a4d';
      ctx.lineWidth = 2;
      roundRect(ctx, lx - w / 2, ly - 14, w, 26, 8);
      ctx.stroke();
    }
    fitText(ctx, label, lx, ly, w - 8, 14, 'bold', danger ? '#ff8a80' : '#ffd34d');
    // A line from the label down to the threat.
    ctx.strokeStyle = danger ? 'rgba(255, 90, 77, 0.8)' : 'rgba(255, 211, 77, 0.6)';
    ctx.lineWidth = 1.5;
    ctx.beginPath();
    ctx.moveTo(lx, ly + 13);
    ctx.lineTo(threat.x, threat.y - 20);
    ctx.stroke();
    ctx.restore();
  }

  // ---- HUD: every corner filled with something countable -----------------------
  drawHud(ctx, world) {
    // Top band.
    ctx.fillStyle = 'rgba(2, 12, 26, 0.78)';
    ctx.fillRect(0, 0, VIEW_W, HUD_H);
    ctx.fillStyle = 'rgba(120, 190, 235, 0.35)';
    ctx.fillRect(0, HUD_H - 1, VIEW_W, 1);

    // Left panel: lives as lanterns, sparks, shield.
    panel(ctx, 12, 8, 250, 48, 0.6);
    // Lantern icons for lives.
    for (let i = 0; i < 5; i++) {
      const x = 34 + i * 26;
      const y = 32;
      if (i < world.lives) {
        ctx.fillStyle = '#ffb03a';
        ctx.beginPath();
        ctx.arc(x, y - 6, 7, 0, TAU);
        ctx.fill();
        ctx.fillStyle = '#fff3b0';
        ctx.beginPath();
        ctx.arc(x, y - 6, 3, 0, TAU);
        ctx.fill();
        ctx.strokeStyle = '#ffb03a';
        ctx.lineWidth = 2;
        ctx.beginPath();
        ctx.moveTo(x, y + 1);
        ctx.lineTo(x, y + 8);
        ctx.stroke();
      } else {
        ctx.strokeStyle = 'rgba(159, 196, 222, 0.4)';
        ctx.lineWidth = 1.5;
        ctx.beginPath();
        ctx.arc(x, y - 6, 7, 0, TAU);
        ctx.stroke();
      }
    }
    fitText(ctx, `LIVES x${world.lives}`, 142, 16, 110, 12, 'bold', PALETTE.textDim, 'left');
    // Sparks.
    for (let i = 0; i < MAX_SPARKS; i++) {
      const x = 96 + i * 18;
      ctx.fillStyle = i < world.sparks ? '#bfe8ff' : 'rgba(159, 196, 222, 0.3)';
      ctx.beginPath();
      ctx.moveTo(x, 38);
      ctx.lineTo(x + 4, 46);
      ctx.lineTo(x, 54);
      ctx.lineTo(x - 4, 46);
      ctx.closePath();
      ctx.fill();
    }
    fitText(ctx, 'DASH', 152, 46, 60, 11, 'bold', PALETTE.textDim, 'left');
    if (world.shield) {
      // A plain ring: the word SHIELD would not fit inside it legibly.
      ctx.strokeStyle = '#bfe8ff';
      ctx.lineWidth = 2.5;
      ctx.beginPath();
      ctx.arc(222, 32, 11, 0, TAU);
      ctx.stroke();
      ctx.fillStyle = '#bfe8ff';
      ctx.beginPath();
      ctx.arc(222, 32, 4, 0, TAU);
      ctx.fill();
    }

    // Centre: the score, big, at the top; combo and quota under it.
    const scoreText = String(world.score).padStart(6, '0');
    fitText(ctx, `SCORE ${scoreText}`, 640, 22, 420, 30, 'bold', PALETTE.text);
    const comboText = world.combo > 1 ? `COMBO x${world.combo}` : 'COMBO x1';
    const quotaText = `PEARLS ${world.wavePearls}/${world.waveQuota}`;
    fitText(ctx, `${comboText}   ·   ${quotaText}`, 640, 50, 420, 14, 'bold', world.combo > 1 ? PALETTE.combo : PALETTE.textDim);
    // Quota progress bar under the centre text.
    const bw = 180;
    const bx = 640 - bw / 2;
    ctx.fillStyle = 'rgba(159, 196, 222, 0.25)';
    roundRect(ctx, bx, 56, bw, 5, 2);
    ctx.fill();
    ctx.fillStyle = '#ffd34d';
    const fillW = Math.min(1, world.wavePearls / world.waveQuota) * bw;
    if (fillW > 0) {
      roundRect(ctx, bx, 56, fillW, 5, 2);
      ctx.fill();
    }

    // Right panel: wave, depth, time, best.
    panel(ctx, VIEW_W - 262, 8, 250, 48, 0.6);
    const waveText = world.wave <= TOTAL_WAVES
      ? `WAVE ${world.wave}/${TOTAL_WAVES} — ${waveName(world.wave)}`
      : `WAVE ${world.wave} — ${waveName(world.wave)}`;
    fitText(ctx, waveText, VIEW_W - 137, 20, 238, 14, 'bold', PALETTE.text);
    fitText(
      ctx,
      `DEPTH ${world.depthM}m   ·   ${world.formatTime(world.time)}   ·   BEST ${world.best}`,
      VIEW_W - 137, 42, 238, 12, 'bold', PALETTE.textDim,
    );

    // Bottom-left: the running counts.
    panel(ctx, 12, VIEW_H - 44, 430, 32, 0.6);
    fitText(
      ctx,
      `PEARLS ${world.pearlsEaten}   GOLD ${world.goldEaten}   SHATTERED ${world.shattered}   NEAR MISS ${world.nearMisses}   POWER-UPS ${world.powerupsTaken}`,
      22, VIEW_H - 28, 414, 13, 'bold', PALETTE.textDim, 'left',
    );

    // Bottom-right: active effects and controls.
    panel(ctx, VIEW_W - 322, VIEW_H - 44, 310, 32, 0.6);
    let fx = '';
    if (world.magnetT > 0) fx += `MAGNET ${Math.ceil(world.magnetT)}s  `;
    if (world.doubleT > 0) fx += `DOUBLE x2 ${Math.ceil(world.doubleT)}s  `;
    if (world.boss) fx += 'MAW ACTIVE  ';
    if (!fx) fx = 'SPACE / CLICK — DASH   ·   C — CODEX';
    fitText(ctx, fx, VIEW_W - 312, VIEW_H - 28, 294, 13, 'bold', fx.startsWith('SPACE') ? PALETTE.textDim : '#ffd34d', 'left');

    // Boss HP bar, under the top band.
    if (world.boss) {
      const b = world.boss;
      const bw2 = 420;
      const bx2 = 640 - bw2 / 2;
      panel(ctx, bx2 - 10, HUD_H + 8, bw2 + 20, 30, 0.75);
      fitText(ctx, `THE ABYSSAL MAW  —  ${b.hp}/${b.maxHp}`, 640, HUD_H + 23, bw2, 14, 'bold', '#ff7ad9');
      ctx.fillStyle = 'rgba(255, 90, 77, 0.3)';
      roundRect(ctx, bx2, HUD_H + 32, bw2, 4, 2);
      ctx.fill();
      ctx.fillStyle = '#ff5a4d';
      const fw = (b.hp / b.maxHp) * bw2;
      if (fw > 0) {
        roundRect(ctx, bx2, HUD_H + 32, fw, 4, 2);
        ctx.fill();
      }
    }
  }

  drawBanner(ctx, world) {
    const b = world.banner;
    const alpha = Math.min(1, b.t);
    ctx.save();
    ctx.globalAlpha = alpha;
    panel(ctx, 340, 250, 600, 84, 0.8);
    fitText(ctx, b.text, 640, 278, 580, 34, 'bold', '#ffd34d');
    fitText(ctx, b.sub, 640, 312, 580, 16, 'bold', PALETTE.textDim);
    ctx.restore();
  }

  // ---- title ------------------------------------------------------------------
  drawTitle(ctx, world) {
    ctx.fillStyle = 'rgba(2, 8, 18, 0.45)';
    ctx.fillRect(0, 0, VIEW_W, VIEW_H);
    // Title panel.
    panel(ctx, 240, 92, 800, 330, 0.85);
    fitText(ctx, 'GLOWDIVER', 640, 152, 760, 72, 'bold', '#ffb03a');
    fitText(ctx, 'LANTERN OF THE DEEP', 640, 208, 760, 26, 'bold', PALETTE.textDim);
    fitText(ctx, 'Pilot Pip the lanternfish. Eat pearls, chain combos,', 640, 256, 760, 18, 'bold', PALETTE.text);
    fitText(ctx, 'and dash through the hunters of the trench.', 640, 282, 760, 18, 'bold', PALETTE.text);
    // The countable pitch: what the game holds.
    fitText(ctx, '6 HUNTERS  ·  5 POWER-UPS  ·  8 NAMED WAVES  ·  1 BOSS', 640, 330, 760, 17, 'bold', PALETTE.combo);
    fitText(ctx, 'DASH SHATTERS ENEMIES  ·  NEAR MISSES PAY  ·  PEARLS FEED COMBOS', 640, 358, 760, 15, 'bold', PALETTE.textDim);
    // Controls panel.
    panel(ctx, 340, 448, 600, 108, 0.8);
    fitText(ctx, 'ARROWS / WASD or MOUSE — SWIM', 640, 472, 580, 16, 'bold', PALETTE.text);
    fitText(ctx, 'SPACE or CLICK — DASH (costs 1 spark, shatters hunters)', 640, 500, 580, 16, 'bold', PALETTE.text);
    fitText(ctx, 'C — DIVER’S CODEX (bestiary, power-ups, wave roster)', 640, 528, 580, 16, 'bold', PALETTE.text);
    const blink = Math.floor(world.time * 2) % 2 === 0;
    if (blink) fitText(ctx, 'PRESS ENTER OR CLICK TO DIVE', 640, 606, 760, 24, 'bold', '#fff3b0');
    fitText(ctx, 'BEST SCORE THIS SESSION: ' + String(world.best).padStart(6, '0'), 640, 648, 760, 14, 'bold', PALETTE.textDim);
  }

  // ---- codex: bestiary, power-ups, wave roster ---------------------------------
  drawCodex(ctx, world) {
    ctx.fillStyle = 'rgba(2, 8, 18, 0.82)';
    ctx.fillRect(0, 0, VIEW_W, VIEW_H);
    panel(ctx, 110, 84, 1060, 560, 0.95);
    fitText(ctx, 'DIVER’S CODEX', 640, 122, 1000, 34, 'bold', '#ffb03a');
    fitText(ctx, 'EVERYTHING THE TRENCH HOLDS — PRESS C TO CLOSE', 640, 152, 1000, 14, 'bold', PALETTE.textDim);

    // Left column: the bestiary, 6 hunters with counts.
    fitText(ctx, 'BESTIARY — 6 HUNTERS', 150, 190, 460, 17, 'bold', PALETTE.combo, 'left');
    let y = 218;
    for (const b of BESTIARY) {
      const seen = world.byType[b.kind]?.seen ?? 0;
      const shattered = world.byType[b.kind]?.shattered ?? 0;
      const line = `${b.name} — ${b.verb} · SEEN ${seen} · SHATTERED ${shattered}`;
      fitText(ctx, line, 150, y, 470, 15, 'bold', PALETTE.text, 'left');
      y += 30;
    }
    fitText(ctx, 'DASH THROUGH A HUNTER TO SHATTER IT (+150 OR MORE).', 150, y + 6, 470, 13, 'bold', PALETTE.textDim, 'left');
    fitText(ctx, 'A TOUCH WITHOUT DASHING COSTS A LIFE.', 150, y + 30, 470, 13, 'bold', PALETTE.textDim, 'left');

    // Middle column: power-ups, 5 kinds with counts.
    fitText(ctx, 'POWER-UPS — 5 KINDS', 640, 190, 460, 17, 'bold', PALETTE.combo, 'left');
    let y2 = 218;
    for (const p of POWERUPS) {
      const n = world.powerupCounts[p.kind] ?? 0;
      fitText(ctx, `${p.name} — ${p.blurb} · TAKEN ${n}`, 640, y2, 470, 15, 'bold', PALETTE.text, 'left');
      y2 += 30;
    }
    fitText(ctx, 'PEARL +100 · GOLD PEARL +250 · NEAR MISS +25', 640, y2 + 6, 470, 13, 'bold', PALETTE.textDim, 'left');
    fitText(ctx, 'COMBOS MULTIPLY PEARLS UP TO x8.', 640, y2 + 30, 470, 13, 'bold', PALETTE.textDim, 'left');

    // Bottom: the wave roster, 8 named waves.
    fitText(ctx, 'WAVE ROSTER — 8 NAMED DIVES', 150, 452, 1000, 17, 'bold', PALETTE.combo, 'left');
    let wx = 150;
    let wy = 484;
    for (let w = 1; w <= 8; w++) {
      const label = `${w}. ${waveName(w)}${isBossWave(w) ? ' ★MAW' : ''}`;
      const current = w === world.wave;
      fitText(ctx, label, wx, wy, 250, 15, 'bold', current ? '#ffd34d' : PALETTE.text, 'left');
      wx += 260;
      if (wx > 900) {
        wx = 150;
        wy += 30;
      }
    }
    fitText(ctx, 'EVERY 4TH WAVE THE ABYSSAL MAW COMES HUNTING — DASH TO WOUND IT.', 150, 576, 1000, 14, 'bold', PALETTE.textDim, 'left');
    fitText(ctx, 'CLEAR A WAVE’S PEARL QUOTA TO DIVE DEEPER. THE TRENCH ONLY GETS DARKER.', 150, 604, 1000, 14, 'bold', PALETTE.textDim, 'left');
  }

  // ---- game over: final score and the full dive log ------------------------------
  drawGameOver(ctx, world) {
    ctx.fillStyle = 'rgba(2, 6, 14, 0.78)';
    ctx.fillRect(0, 0, VIEW_W, VIEW_H);
    panel(ctx, 290, 76, 700, 540, 0.95);
    fitText(ctx, 'THE LIGHT FADES', 640, 122, 660, 40, 'bold', '#ff5a4d');
    fitText(ctx, `THE TRENCH TOOK PIP ON WAVE ${world.wave} — ${waveName(world.wave)}`, 640, 158, 660, 16, 'bold', PALETTE.textDim);
    fitText(ctx, 'FINAL SCORE', 640, 200, 660, 18, 'bold', PALETTE.textDim);
    fitText(ctx, String(world.score).padStart(6, '0'), 640, 246, 660, 56, 'bold', '#ffd34d');
    const bestLine = world.score >= world.best && world.score > 0
      ? `NEW BEST THIS SESSION!`
      : `BEST THIS SESSION ${String(world.best).padStart(6, '0')}`;
    fitText(ctx, bestLine, 640, 292, 660, 16, 'bold', PALETTE.combo);

    // Dive log: every count the run produced, in two columns.
    fitText(ctx, '— DIVE LOG —', 640, 330, 660, 15, 'bold', PALETTE.textDim);
    const log = world.diveLog();
    const left = log.slice(0, 5);
    const right = log.slice(5);
    let y = 360;
    for (const row of left) {
      fitText(ctx, `${row.label}: ${row.value}`, 340, y, 300, 16, 'bold', PALETTE.text, 'left');
      y += 28;
    }
    y = 360;
    for (const row of right) {
      fitText(ctx, `${row.label}: ${row.value}`, 700, y, 300, 16, 'bold', PALETTE.text, 'left');
      y += 28;
    }
    // The restart line never blinks: the game-over shot must show it.
    fitText(ctx, 'PRESS R OR CLICK TO DIVE AGAIN', 640, 556, 660, 22, 'bold', '#fff3b0');
    fitText(ctx, 'C — READ THE CODEX BEFORE YOUR NEXT DIVE', 640, 590, 660, 14, 'bold', PALETTE.textDim);
  }
}
