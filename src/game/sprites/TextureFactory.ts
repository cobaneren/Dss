import Phaser from 'phaser';

/**
 * Handcrafted pixel-art palette anchored to the player mage spritesheet:
 * warm plum-ink outlines (#120a14), deep stone purples/slates, antique gold,
 * patchwork crimson/jade/teal tones, and blazing readable combat highlights.
 */
const INK = '#120a14';
const INK_SOFT = '#23162a';

interface PixelGrid {
  w: number;
  h: number;
  ctx: CanvasRenderingContext2D;
  canvas: HTMLCanvasElement;
  px: (x: number, y: number, color: string, alpha?: number) => void;
  rect: (x: number, y: number, w: number, h: number, color: string, alpha?: number) => void;
  ellipse: (
    cx: number,
    cy: number,
    rx: number,
    ry: number,
    color: string,
    alpha?: number,
    dither?: boolean
  ) => void;
  ring: (
    cx: number,
    cy: number,
    rx: number,
    ry: number,
    thickness: number,
    color: string,
    alpha?: number
  ) => void;
  line: (x0: number, y0: number, x1: number, y1: number, color: string, thick?: number, alpha?: number) => void;
  poly: (pts: [number, number][], color: string, alpha?: number) => void;
  outline: (color?: string, alpha?: number) => void;
  blitTo: (targetW: number, targetH: number) => HTMLCanvasElement;
}

function makeCanvas(w: number, h: number): [HTMLCanvasElement, CanvasRenderingContext2D] {
  const canvas = document.createElement('canvas');
  canvas.width = w;
  canvas.height = h;
  const ctx = canvas.getContext('2d')!;
  ctx.imageSmoothingEnabled = false;
  return [canvas, ctx];
}

function makePixelGrid(w: number, h: number): PixelGrid {
  const [canvas, ctx] = makeCanvas(w, h);

  const px = (x: number, y: number, color: string, alpha = 1) => {
    const ix = Math.round(x);
    const iy = Math.round(y);
    if (ix < 0 || iy < 0 || ix >= w || iy >= h) return;
    if (alpha < 1) {
      ctx.save();
      ctx.globalAlpha = alpha;
      ctx.fillStyle = color;
      ctx.fillRect(ix, iy, 1, 1);
      ctx.restore();
    } else {
      ctx.fillStyle = color;
      ctx.fillRect(ix, iy, 1, 1);
    }
  };

  const rect = (x: number, y: number, rw: number, rh: number, color: string, alpha = 1) => {
    const ix = Math.round(x);
    const iy = Math.round(y);
    const iw = Math.round(rw);
    const ih = Math.round(rh);
    if (alpha < 1) {
      ctx.save();
      ctx.globalAlpha = alpha;
      ctx.fillStyle = color;
      ctx.fillRect(ix, iy, iw, ih);
      ctx.restore();
    } else {
      ctx.fillStyle = color;
      ctx.fillRect(ix, iy, iw, ih);
    }
  };

  const ellipse = (
    cx: number,
    cy: number,
    rx: number,
    ry: number,
    color: string,
    alpha = 1,
    dither = false
  ) => {
    const minX = Math.max(0, Math.floor(cx - rx));
    const maxX = Math.min(w - 1, Math.ceil(cx + rx));
    const minY = Math.max(0, Math.floor(cy - ry));
    const maxY = Math.min(h - 1, Math.ceil(cy + ry));
    ctx.save();
    if (alpha < 1) ctx.globalAlpha = alpha;
    ctx.fillStyle = color;
    for (let y = minY; y <= maxY; y++) {
      for (let x = minX; x <= maxX; x++) {
        if (dither && ((x + y) & 1) === 1) continue;
        const dx = (x + 0.5 - cx) / rx;
        const dy = (y + 0.5 - cy) / ry;
        if (dx * dx + dy * dy <= 1.0) {
          ctx.fillRect(x, y, 1, 1);
        }
      }
    }
    ctx.restore();
  };

  const ring = (
    cx: number,
    cy: number,
    rx: number,
    ry: number,
    thickness: number,
    color: string,
    alpha = 1
  ) => {
    const outerRx = rx + thickness * 0.5;
    const outerRy = ry + thickness * 0.5;
    const innerRx = Math.max(0.1, rx - thickness * 0.5);
    const innerRy = Math.max(0.1, ry - thickness * 0.5);
    const minX = Math.max(0, Math.floor(cx - outerRx - 1));
    const maxX = Math.min(w - 1, Math.ceil(cx + outerRx + 1));
    const minY = Math.max(0, Math.floor(cy - outerRy - 1));
    const maxY = Math.min(h - 1, Math.ceil(cy + outerRy + 1));
    ctx.save();
    if (alpha < 1) ctx.globalAlpha = alpha;
    ctx.fillStyle = color;
    for (let y = minY; y <= maxY; y++) {
      for (let x = minX; x <= maxX; x++) {
        const dx = x + 0.5 - cx;
        const dy = y + 0.5 - cy;
        const dOut = (dx * dx) / (outerRx * outerRx) + (dy * dy) / (outerRy * outerRy);
        const dIn = (dx * dx) / (innerRx * innerRx) + (dy * dy) / (innerRy * innerRy);
        if (dOut <= 1.0 && dIn >= 1.0) {
          ctx.fillRect(x, y, 1, 1);
        }
      }
    }
    ctx.restore();
  };

  const line = (
    x0: number,
    y0: number,
    x1: number,
    y1: number,
    color: string,
    thick = 1,
    alpha = 1
  ) => {
    let ix0 = Math.round(x0);
    let iy0 = Math.round(y0);
    const ix1 = Math.round(x1);
    const iy1 = Math.round(y1);
    const dx = Math.abs(ix1 - ix0);
    const dy = Math.abs(iy1 - iy0);
    const sx = ix0 < ix1 ? 1 : -1;
    const sy = iy0 < iy1 ? 1 : -1;
    let err = dx - dy;
    const off = Math.floor(thick / 2);
    ctx.save();
    if (alpha < 1) ctx.globalAlpha = alpha;
    ctx.fillStyle = color;
    for (;;) {
      ctx.fillRect(ix0 - off, iy0 - off, thick, thick);
      if (ix0 === ix1 && iy0 === iy1) break;
      const e2 = err * 2;
      if (e2 > -dy) {
        err -= dy;
        ix0 += sx;
      }
      if (e2 < dx) {
        err += dx;
        iy0 += sy;
      }
    }
    ctx.restore();
  };

  const poly = (pts: [number, number][], color: string, alpha = 1) => {
    if (pts.length < 3) return;
    let minY = h;
    let maxY = 0;
    for (const [, py] of pts) {
      if (py < minY) minY = py;
      if (py > maxY) maxY = py;
    }
    minY = Math.max(0, Math.floor(minY));
    maxY = Math.min(h - 1, Math.ceil(maxY));
    ctx.save();
    if (alpha < 1) ctx.globalAlpha = alpha;
    ctx.fillStyle = color;
    for (let y = minY; y <= maxY; y++) {
      const scanY = y + 0.5;
      const xs: number[] = [];
      for (let i = 0; i < pts.length; i++) {
        const [x1, y1] = pts[i];
        const [x2, y2] = pts[(i + 1) % pts.length];
        if ((y1 <= scanY && y2 > scanY) || (y2 <= scanY && y1 > scanY)) {
          xs.push(x1 + ((scanY - y1) / (y2 - y1)) * (x2 - x1));
        }
      }
      xs.sort((a, b) => a - b);
      for (let i = 0; i + 1 < xs.length; i += 2) {
        const xStart = Math.max(0, Math.floor(xs[i]));
        const xEnd = Math.min(w - 1, Math.ceil(xs[i + 1]));
        if (xEnd >= xStart) {
          ctx.fillRect(xStart, y, xEnd - xStart + 1, 1);
        }
      }
    }
    ctx.restore();
  };

  /** Adds a crisp 1px cardinal warm-ink outline around all opaque pixels. */
  const outline = (color = INK, alpha = 1) => {
    const img = ctx.getImageData(0, 0, w, h);
    const data = img.data;
    const marks: [number, number][] = [];
    for (let y = 0; y < h; y++) {
      for (let x = 0; x < w; x++) {
        const a = data[(y * w + x) * 4 + 3];
        if (a > 24) continue;
        const hasN = y > 0 && data[((y - 1) * w + x) * 4 + 3] > 24;
        const hasS = y < h - 1 && data[((y + 1) * w + x) * 4 + 3] > 24;
        const hasW = x > 0 && data[(y * w + (x - 1)) * 4 + 3] > 24;
        const hasE = x < w - 1 && data[(y * w + (x + 1)) * 4 + 3] > 24;
        if (hasN || hasS || hasW || hasE) marks.push([x, y]);
      }
    }
    ctx.save();
    if (alpha < 1) ctx.globalAlpha = alpha;
    ctx.fillStyle = color;
    for (let i = 0; i < marks.length; i++) {
      ctx.fillRect(marks[i][0], marks[i][1], 1, 1);
    }
    ctx.restore();
  };

  const blitTo = (targetW: number, targetH: number): HTMLCanvasElement => {
    const [out, octx] = makeCanvas(targetW, targetH);
    octx.imageSmoothingEnabled = false;
    octx.drawImage(canvas, 0, 0, w, h, 0, 0, targetW, targetH);
    return out;
  };

  return { w, h, ctx, canvas, px, rect, ellipse, ring, line, poly, outline, blitTo };
}

function register(scene: Phaser.Scene, key: string, canvas: HTMLCanvasElement): void {
  if (scene.textures.exists(key)) {
    scene.textures.remove(key);
  }
  scene.textures.addCanvas(key, canvas);
  scene.textures.get(key).setFilter(Phaser.Textures.FilterMode.NEAREST);
}

function hasLoaded(scene: Phaser.Scene, key: string): boolean {
  return scene.textures.exists(key);
}

/**
 * Generates remaining crisp pixel-art FX textures and skips any key already
 * preloaded from handcrafted PNG assets in /public/assets/px/.
 */
export function buildProceduralTextures(scene: Phaser.Scene): void {
  if (!hasLoaded(scene, 'arena_tile')) buildArenaTile(scene);
  buildContactShadow(scene);
  buildSoftGlow(scene);
  if (!hasLoaded(scene, 'mage')) buildMageFallback(scene);
  buildHitbox(scene);
  if (!hasLoaded(scene, 'enemy_swarm')) buildSwarmEnemy(scene);
  if (!hasLoaded(scene, 'enemy_shooter')) buildShooterEnemy(scene);
  buildEnemyBullets(scene);
  if (!hasLoaded(scene, 'spell_fire')) buildSpellFire(scene);
  if (!hasLoaded(scene, 'spell_water')) buildSpellWater(scene);
  if (!hasLoaded(scene, 'spell_earth')) buildSpellEarth(scene);
  if (!hasLoaded(scene, 'spell_wind')) buildSpellWind(scene);
  buildMagicRing(scene);
  buildSanctumTexture(scene);
  buildArenaLandmarks(scene);
  buildExtraSpellTextures(scene);
  buildDragonTextures(scene);
  buildMilestone3Textures(scene);
  if (!hasLoaded(scene, 'enemy_boss')) buildBossTexture(scene);
  if (!hasLoaded(scene, 'gem_small')) buildXpGems(scene);
  buildSpark(scene);
  buildDamageBitmapFont(scene);
  buildVignetteTexture(scene);
}

function buildArenaTile(scene: Phaser.Scene): void {
  // 128x128 pixel-art dungeon flagstone tile -> scaled 4x to 512x512 (crisp 1px = 4px canvas)
  const g = makePixelGrid(128, 128);
  g.rect(0, 0, 128, 128, '#171124'); // deep plum mortar

  let seed = 4219;
  const rng = () => {
    seed = (seed * 16807) % 2147483647;
    return (seed - 1) / 2147483646;
  };

  const stoneBase = ['#231a34', '#261d3a', '#29203d', '#211932', '#2b2140'];
  const tile = 32;

  for (let row = 0; row < 4; row++) {
    const offset = row % 2 === 1 ? 16 : 0;
    for (let col = -1; col < 5; col++) {
      const bx = col * tile + offset;
      const by = row * tile;
      const x0 = bx + 1;
      const y0 = by + 1;
      const sw = tile - 2;
      const sh = tile - 2;
      const base = stoneBase[Math.floor(rng() * stoneBase.length)];

      // Main cobblestone body
      g.rect(x0, y0, sw, sh, base);
      // Shaded chamfered inner top/left bevel highlight & bottom/right shadow
      g.rect(x0 + 1, y0, sw - 2, 1, '#3b2f56');
      g.rect(x0, y0 + 1, 1, sh - 2, '#34294c');
      g.rect(x0 + 1, y0 + sh - 1, sw - 2, 1, '#1b1429');
      g.rect(x0 + sw - 1, y0 + 1, 1, sh - 2, '#1e162e');

      // Rounded corner mortar nicks
      g.px(x0, y0, '#171124');
      g.px(x0 + sw - 1, y0, '#171124');
      g.px(x0, y0 + sh - 1, '#171124');
      g.px(x0 + sw - 1, y0 + sh - 1, '#171124');

      // Subtle pixel surface speckles & mossy stone flecks
      const flecks = 3 + Math.floor(rng() * 4);
      for (let f = 0; f < flecks; f++) {
        const fx = x0 + 3 + Math.floor(rng() * (sw - 6));
        const fy = y0 + 3 + Math.floor(rng() * (sh - 6));
        g.px(fx, fy, rng() > 0.5 ? '#352a4e' : '#1d152c');
      }

      // Occasional tiny pixel stone crack or moss tuft
      if (rng() < 0.34) {
        const cx = x0 + 6 + Math.floor(rng() * (sw - 14));
        const cy = y0 + 6 + Math.floor(rng() * (sh - 12));
        g.line(cx, cy, cx + 4, cy + 2, '#181226');
        g.line(cx + 4, cy + 2, cx + 6, cy + 5, '#181226');
        g.px(cx + 2, cy, '#3d3058', 0.6);
      }

      // Subtle corner brass/turquoise micro rune inlaid on alternate tiles
      if ((row + col + 4) % 4 === 0 && bx >= 0 && bx < 128) {
        g.rect(x0 + 13, y0 + 13, 4, 4, '#2f2447');
        g.px(x0 + 14, y0 + 14, '#5e5078');
        g.px(x0 + 15, y0 + 15, '#2dd4bf', 0.25);
      }
      if (rng() < 0.22) {
        const mx = x0 + 1 + Math.floor(rng() * (sw - 4));
        const my = y0 + sh - 2;
        g.px(mx, my, '#2e5950');
        g.px(mx + 1, my, '#3a6f62');
      }
    }
  }

  register(scene, 'arena_tile', g.blitTo(512, 512));
}

function buildContactShadow(scene: Phaser.Scene): void {
  // Crisp dithered retro RPG ground shadow
  const g = makePixelGrid(32, 16);
  g.ellipse(16, 8, 13, 6, '#0b0714', 0.45, true);
  g.ellipse(16, 8, 9, 4, '#0b0714', 0.55, false);
  register(scene, 'shadow', g.blitTo(96, 48));
}

function buildSoftGlow(scene: Phaser.Scene): void {
  // Stepped pixel aura halo (3 concentric dithered bands — reads like pixel bloom!)
  const g = makePixelGrid(32, 32);
  g.ellipse(16, 16, 15, 15, '#ffffff', 0.14, true);
  g.ellipse(16, 16, 11, 11, '#ffffff', 0.26, true);
  g.ellipse(16, 16, 7, 7, '#ffffff', 0.45, false);
  g.ellipse(16, 16, 3.5, 3.5, '#ffffff', 0.78, false);
  register(scene, 'soft_glow', g.blitTo(128, 128));
}

function buildMageFallback(scene: Phaser.Scene): void {
  // Tiny fallback icon if ever referenced; real hero renders from mage_sheet
  const g = makePixelGrid(32, 32);
  g.rect(11, 14, 10, 12, '#3e6259');
  g.rect(12, 15, 4, 5, '#cb372f');
  g.rect(16, 20, 4, 5, '#467da0');
  g.rect(12, 9, 8, 5, '#f1c7a6');
  g.poly([[6, 11], [26, 11], [20, 4], [12, 6]], '#6c493b');
  g.outline(INK);
  register(scene, 'mage', g.blitTo(144, 144));
}

function buildHitbox(scene: Phaser.Scene): void {
  // Standard subtle pixel diamond core
  const g1 = makePixelGrid(16, 16);
  g1.poly([[8, 4], [12, 8], [8, 12], [4, 8]], '#7ef6e5');
  g1.poly([[8, 6], [10, 8], [8, 10], [6, 8]], '#ffffff');
  g1.outline(INK);
  register(scene, 'hitbox_std', g1.blitTo(40, 40));

  // High-contrast precision pixel core
  const g2 = makePixelGrid(16, 16);
  g2.ring(8, 8, 5.5, 5.5, 1.4, '#ffdf6b');
  g2.poly([[8, 5], [11, 8], [8, 11], [5, 8]], '#2dd4bf');
  g2.rect(7, 7, 2, 2, '#ffffff');
  g2.outline(INK);
  register(scene, 'hitbox_hc', g2.blitTo(48, 48));
}

function drawSwarmFrame(frameB: boolean): HTMLCanvasElement {
  // Chubby horned plum-crimson imp-slime matching the mage's cute-serious pixel proportions
  const g = makePixelGrid(32, 32);
  const squish = frameB ? 1 : 0;
  const oy = frameB ? 1 : 0;

  // Little curved devil horns
  g.poly([[8, 12 + oy], [5, 5 + oy], [11, 9 + oy]], '#f2d675');
  g.poly([[24, 12 + oy], [27, 5 + oy], [21, 9 + oy]], '#f2d675');
  g.px(7, 7 + oy, '#fff3c4');
  g.px(25, 7 + oy, '#fff3c4');

  // Round squishy body
  g.ellipse(16, 19 + oy, 9 + squish, 7.5 - squish * 0.5, '#7e2444');
  g.ellipse(16, 17.5 + oy, 8 + squish, 6 - squish * 0.5, '#b63455');
  g.ellipse(14.5, 14.5 + oy, 5, 3, '#dc5a6c'); // cel-cluster pixel highlight
  g.rect(12, 13 + oy, 2, 1, '#ff9aa2');

  // Tiny stubby feet
  g.rect(9 - squish, 25, 4, 2 + (frameB ? 0 : 1), '#521830');
  g.rect(19 + squish, 25, 4, 2 + (frameB ? 1 : 0), '#521830');

  // Fierce glowing amber eyes
  g.rect(11, 18 + oy, 3, 3, '#1e0a16');
  g.rect(18, 18 + oy, 3, 3, '#1e0a16');
  g.rect(12, 18 + oy, 2, 2, '#ffd166');
  g.rect(18, 18 + oy, 2, 2, '#ffd166');
  g.px(12, 18 + oy, '#fff9d6');
  g.px(18, 18 + oy, '#fff9d6');

  // Grumpy pixel fang grin
  g.rect(14, 22 + oy, 4, 1, '#1e0a16');
  g.px(14, 22 + oy, '#fff4e0');
  g.px(17, 22 + oy, '#fff4e0');

  g.outline(INK);
  return g.blitTo(96, 96);
}

function buildSwarmEnemy(scene: Phaser.Scene): void {
  register(scene, 'enemy_swarm', drawSwarmFrame(false));
  register(scene, 'enemy_swarm_b', drawSwarmFrame(true));
}

function drawShooterFrame(frameB: boolean): HTMLCanvasElement {
  // Hooded floating cultist acolyte clutching a glowing crimson orb
  const g = makePixelGrid(36, 36);
  const bob = frameB ? -1 : 1;

  // Swirling tattered cloak hem
  g.poly([[11, 21 + bob], [25, 21 + bob], [27, 30 + bob], [22, 28 + bob], [18, 31 + bob], [14, 28 + bob], [9, 30 + bob]], '#35224c');
  g.rect(12, 21 + bob, 12, 6, '#4d326c');
  g.rect(14, 22 + bob, 4, 5, '#68448c'); // cloak highlight strip
  g.rect(16, 22 + bob, 4, 7, '#c88f44'); // antique gold tabard

  // Pointed dark hood & brim
  g.poly([[18, 4 + bob], [27, 16 + bob], [9, 16 + bob]], '#3b2454');
  g.poly([[18, 6 + bob], [24, 16 + bob], [11, 16 + bob]], '#563777');
  g.line(18, 6 + bob, 13, 14 + bob, '#7c55a3'); // highlight ridge

  // Void face cavity + glowing ruby cyclops/twin eyes
  g.ellipse(18, 17 + bob, 5.5, 4, '#160c1f');
  g.rect(14, 16 + bob, 2, 2, '#ff4d6d');
  g.rect(20, 16 + bob, 2, 2, '#ff4d6d');
  g.px(14, 16 + bob, '#ffd6de');
  g.px(20, 16 + bob, '#ffd6de');

  // Floating ruby casting orb beside hood
  const ox = frameB ? 28 : 27;
  const oy = frameB ? 15 : 18;
  g.ellipse(ox, oy, 3.2, 3.2, '#b82546');
  g.ellipse(ox, oy, 2.1, 2.1, '#ff5d7d');
  g.px(ox - 1, oy - 1, '#ffffff');

  // Gold hood pin
  g.rect(17, 20 + bob, 2, 2, '#f2c66d');

  g.outline(INK);
  return g.blitTo(112, 112);
}

function buildShooterEnemy(scene: Phaser.Scene): void {
  register(scene, 'enemy_shooter', drawShooterFrame(false));
  register(scene, 'enemy_shooter_b', drawShooterFrame(true));
}

function buildEnemyBullets(scene: Phaser.Scene): void {
  // Detailed multi-stop faceted crimson orb with incandescent core & plum-ink rim (unmistakable on Depth 50!)
  const g1 = makePixelGrid(28, 28);
  g1.ellipse(14, 14, 10.5, 10.5, '#7f0828');
  g1.ellipse(14, 14, 9.2, 9.2, '#ff1744');
  g1.ellipse(14, 14, 7.2, 7.2, '#ff5c82');
  g1.ellipse(13.5, 13.5, 5.2, 5.2, '#ffb3c6');
  g1.ellipse(13.5, 13.5, 3.6, 3.6, '#ffffff');
  g1.rect(10, 9, 2, 2, '#fff5f7');
  g1.px(19, 17, '#b50d3a');
  g1.px(18, 18, '#b50d3a');
  g1.px(14, 3, '#ff6b8b');
  g1.px(14, 24, '#ff6b8b');
  g1.px(3, 14, '#ff6b8b');
  g1.px(24, 14, '#ff6b8b');
  g1.outline(INK);
  register(scene, 'bullet_enemy', g1.blitTo(56, 56));

  const g2 = makePixelGrid(32, 32);
  g2.ellipse(16, 16, 12.6, 12.6, '#b45309');
  g2.ellipse(16, 16, 11.4, 11.4, '#ffea00');
  g2.ellipse(16, 16, 9.2, 9.2, '#ff0054');
  g2.ellipse(16, 16, 6.8, 6.8, '#ff7aa2');
  g2.ellipse(15.5, 15.5, 4.4, 4.4, '#ffffff');
  g2.rect(11, 10, 2, 2, '#ffffff');
  g2.outline(INK);
  register(scene, 'bullet_enemy_hc', g2.blitTo(64, 64));
}

function buildSpellFire(scene: Phaser.Scene): void {
  // Horizontal pixel comet fireball (nose faces +X)
  const g = makePixelGrid(28, 18);
  g.poly([[2, 9], [11, 4], [18, 6], [11, 14]], '#c63020', 0.85);
  g.poly([[5, 9], [12, 6], [17, 9], [12, 12]], '#ff7b29', 0.92);
  g.ellipse(18, 9, 6.2, 5.2, '#ff6b2b');
  g.ellipse(19.5, 9, 4.4, 3.8, '#ffd166');
  g.ellipse(21, 9, 2.2, 2.2, '#fffbe6');
  g.px(4, 6, '#ffd166');
  g.px(6, 13, '#ff7b29');
  g.outline(INK_SOFT);
  register(scene, 'spell_fire', g.blitTo(96, 64));
}

function buildSpellWater(scene: Phaser.Scene): void {
  // Crisp pixel tidal wave orb
  const g = makePixelGrid(24, 24);
  g.ellipse(12, 12, 8.2, 8.2, '#0ea5c6');
  g.ellipse(11.5, 11.5, 6.5, 6.5, '#22d3ee');
  g.ellipse(9.5, 9, 3.5, 2.6, '#a5f3fc');
  g.rect(8, 7, 2, 2, '#ffffff');
  g.px(15, 15, '#086788');
  g.px(16, 14, '#086788');
  g.px(18, 9, '#e0f2fe');
  g.outline('#0c2940');
  register(scene, 'spell_water', g.blitTo(80, 80));
}

function buildSpellEarth(scene: Phaser.Scene): void {
  // Chunky mossy pixel stone shard
  const g = makePixelGrid(26, 26);
  g.poly([[13, 3], [22, 10], [20, 21], [12, 23], [4, 18], [5, 8]], '#53433b');
  g.poly([[13, 4], [20, 10], [16, 16], [7, 13], [6, 9]], '#836b58');
  g.poly([[13, 4], [18, 9], [11, 10], [7, 9]], '#4ade80'); // moss cap
  g.px(12, 6, '#bbf7d0');
  g.px(15, 7, '#bbf7d0');
  g.line(11, 13, 15, 19, '#2b201c');
  g.line(15, 16, 18, 17, '#f2c66d'); // gold mineral vein
  g.outline(INK);
  register(scene, 'spell_earth', g.blitTo(88, 88));
}

function buildSpellWind(scene: Phaser.Scene): void {
  // Razor pixel gale crescent facing +X
  const g = makePixelGrid(24, 28);
  g.poly([[6, 3], [14, 7], [19, 14], [14, 21], [6, 25], [11, 18], [13, 14], [11, 10]], '#8be9fd');
  g.poly([[8, 5], [15, 9], [18, 14], [15, 19], [8, 23], [13, 16], [14, 14], [13, 12]], '#e0ffff');
  g.rect(16, 12, 2, 4, '#ffffff');
  g.px(4, 10, '#c084fc');
  g.px(4, 18, '#c084fc');
  g.outline('#251c48');
  register(scene, 'spell_wind', g.blitTo(84, 96));
}

function buildMagicRing(scene: Phaser.Scene): void {
  // Crisp stepped pixel shockwave halo ring (tintable white)
  const g = makePixelGrid(48, 48);
  g.ring(24, 24, 20, 20, 3.2, '#ffffff', 0.45);
  g.ring(24, 24, 19.5, 19.5, 1.5, '#ffffff', 0.92);
  g.ring(24, 24, 15, 15, 1, '#ffffff', 0.35);
  // 8 cardinal/diagonal pixel tick runes
  for (let i = 0; i < 8; i++) {
    const a = (i * Math.PI) / 4;
    g.rect(24 + Math.cos(a) * 19.5 - 1, 24 + Math.sin(a) * 19.5 - 1, 2, 2, '#ffffff', 0.95);
  }
  register(scene, 'ring_aoe', g.blitTo(160, 160));
}

function buildXpGems(scene: Phaser.Scene): void {
  const drawGem = (key: string, hi: string, mid: string, dark: string, canvasSize: number) => {
    const g = makePixelGrid(16, 16);
    g.poly([[8, 2], [13, 8], [8, 14], [3, 8]], dark);
    g.poly([[8, 3], [12, 8], [8, 12], [4, 8]], mid);
    g.poly([[8, 3], [11, 7], [8, 8], [5, 7]], hi);
    g.rect(7, 4, 2, 2, '#ffffff');
    g.outline(INK);
    register(scene, key, g.blitTo(canvasSize, canvasSize));
  };

  drawGem('gem_small', '#99f6e4', '#2dd4bf', '#0f766e', 48);
  drawGem('gem_med', '#bae6fd', '#38bdf8', '#0369a1', 56);
  drawGem('gem_mega', '#fef08a', '#f4c258', '#b45309', 68);
}

function buildSpark(scene: Phaser.Scene): void {
  // Crisp pixel 4-point star sparkle
  const g = makePixelGrid(16, 16);
  g.rect(7, 2, 2, 12, '#ffffff', 0.85);
  g.rect(2, 7, 12, 2, '#ffffff', 0.85);
  g.rect(6, 6, 4, 4, '#ffffff', 1);
  g.px(5, 5, '#ffffff', 0.6);
  g.px(10, 5, '#ffffff', 0.6);
  g.px(5, 10, '#ffffff', 0.6);
  g.px(10, 10, '#ffffff', 0.6);
  register(scene, 'spark', g.blitTo(48, 48));
}

// Handcrafted 5x7 pixel font bitmaps for authentic crisp floating damage pops
const PIXEL_FONT_5X7: Record<string, string[]> = {
  '0': ['01110', '10001', '10011', '10101', '11001', '10001', '01110'],
  '1': ['00100', '01100', '00100', '00100', '00100', '00100', '01110'],
  '2': ['01110', '10001', '00001', '00110', '01000', '10000', '11111'],
  '3': ['11110', '00001', '00001', '01110', '00001', '00001', '11110'],
  '4': ['00010', '00110', '01010', '10010', '11111', '00010', '00010'],
  '5': ['11111', '10000', '10000', '11110', '00001', '00001', '11110'],
  '6': ['01110', '10000', '10000', '11110', '10001', '10001', '01110'],
  '7': ['11111', '00001', '00010', '00100', '01000', '01000', '01000'],
  '8': ['01110', '10001', '10001', '01110', '10001', '10001', '01110'],
  '9': ['01110', '10001', '10001', '01111', '00001', '00001', '01110'],
  '+': ['00000', '00100', '00100', '11111', '00100', '00100', '00000'],
  '!': ['00100', '00100', '00100', '00100', '00100', '00000', '00100'],
  '-': ['00000', '00000', '00000', '11111', '00000', '00000', '00000'],
};

function buildDamageBitmapFont(scene: Phaser.Scene): void {
  const chars = '0123456789+!-';
  const cellW = 30;
  const cellH = 42;
  const [c, ctx] = makeCanvas(cellW * chars.length, cellH);
  ctx.imageSmoothingEnabled = false;

  const pxSize = 4; // crisp 5x4 = 20px wide, 7x4 = 28px tall inside 30x42 cell
  for (let i = 0; i < chars.length; i++) {
    const ch = chars[i];
    const rows = PIXEL_FONT_5X7[ch];
    if (!rows) continue;
    const ox = i * cellW + 5;
    const oy = 7;

    // 1px dark plum outline + drop shadow around every bitmap pixel
    ctx.fillStyle = INK;
    for (let ry = 0; ry < 7; ry++) {
      for (let rx = 0; rx < 5; rx++) {
        if (rows[ry][rx] !== '1') continue;
        ctx.fillRect(ox + rx * pxSize - 3, oy + ry * pxSize - 3, pxSize + 6, pxSize + 6);
        ctx.fillRect(ox + rx * pxSize, oy + ry * pxSize + 4, pxSize + 3, pxSize + 3);
      }
    }

    // Pure white core so WebGL setTint() tints damage pops cleanly
    ctx.fillStyle = '#ffffff';
    for (let ry = 0; ry < 7; ry++) {
      for (let rx = 0; rx < 5; rx++) {
        if (rows[ry][rx] !== '1') continue;
        ctx.fillRect(ox + rx * pxSize, oy + ry * pxSize, pxSize, pxSize);
      }
    }
  }

  register(scene, 'dmg_font_sheet', c);

  if (scene.cache.bitmapFont.exists('dmg_font')) {
    scene.cache.bitmapFont.remove('dmg_font');
  }

  const fontData = Phaser.GameObjects.RetroFont.Parse(scene, {
    image: 'dmg_font_sheet',
    width: cellW,
    height: cellH,
    chars,
    charsPerRow: chars.length,
    'offset.x': 0,
    'offset.y': 0,
    'spacing.x': 0,
    'spacing.y': 0,
    lineSpacing: 0,
  });
  scene.cache.bitmapFont.add('dmg_font', fontData);
}

function buildVignetteTexture(scene: Phaser.Scene): void {
  const g = makePixelGrid(128, 72);
  // Subtle stepped pixel-dithered dark edge vignette
  for (let y = 0; y < 72; y++) {
    for (let x = 0; x < 128; x++) {
      const dx = (x + 0.5 - 64) / 64;
      const dy = (y + 0.5 - 36) / 36;
      const d = Math.hypot(dx, dy);
      if (d > 1.18) {
        g.px(x, y, '#080512', 0.62);
      } else if (d > 1.02 && ((x + y) & 1) === 0) {
        g.px(x, y, '#080512', 0.42);
      } else if (d > 0.88 && (x & 1) === 0 && (y & 1) === 0) {
        g.px(x, y, '#080512', 0.25);
      }
    }
  }
  register(scene, 'vignette', g.blitTo(512, 288));
}

function buildSanctumTexture(scene: Phaser.Scene): void {
  // Handcrafted pixel-art octagonal alchemy dais centerpiece (180x180 -> 4x = 720x720)
  const g = makePixelGrid(180, 180);
  const cx = 90;
  const cy = 90;

  // Soft inlaid stone floor aura
  g.ellipse(cx, cy, 80, 80, '#2dd4bf', 0.08, true);
  g.ellipse(cx, cy, 56, 56, '#7c3aed', 0.08, true);

  // Outer carved stone curb + gold pixel rim
  g.ring(cx, cy, 74, 74, 5, '#191328', 0.8);
  g.ring(cx, cy, 70, 70, 2, '#f4c258', 0.5);
  g.ring(cx, cy, 62, 62, 1.5, '#2dd4bf', 0.38);

  // Inscribed 8-point pixel star
  const drawPoly = (sides: number, radius: number, rot: number, color: string, alpha: number) => {
    for (let i = 0; i < sides; i++) {
      const a0 = rot + (i * Math.PI * 2) / sides;
      const a1 = rot + ((i + 1) * Math.PI * 2) / sides;
      g.line(
        cx + Math.cos(a0) * radius,
        cy + Math.sin(a0) * radius,
        cx + Math.cos(a1) * radius,
        cy + Math.sin(a1) * radius,
        color,
        1,
        alpha
      );
    }
  };
  drawPoly(4, 62, 0, '#f4c258', 0.42);
  drawPoly(4, 62, Math.PI / 4, '#2dd4bf', 0.38);

  // 8 cardinal pixel diamond jewel inlays
  const elCols = ['#ff6b35', '#22d3ee', '#4ade80', '#c084fc'];
  for (let i = 0; i < 8; i++) {
    const a = (i * Math.PI) / 4;
    const rx = cx + Math.cos(a) * 66;
    const ry = cy + Math.sin(a) * 66;
    g.rect(rx - 2, ry - 2, 4, 4, '#181124');
    g.rect(rx - 1, ry - 1, 2, 2, i % 2 === 0 ? elCols[(i / 2) % 4] : '#f4c258', 0.8);
  }

  // Inner seal circles + compass tick marks
  g.ring(cx, cy, 34, 34, 2, '#f4c258', 0.42);
  g.ring(cx, cy, 24, 24, 1.5, '#5eead4', 0.35);
  for (let i = 0; i < 4; i++) {
    const a = (i * Math.PI) / 2;
    g.line(cx + Math.cos(a) * 20, cy + Math.sin(a) * 20, cx + Math.cos(a) * 42, cy + Math.sin(a) * 42, '#f4c258', 1, 0.35);
  }
  g.poly([[cx, cy - 8], [cx + 8, cy], [cx, cy + 8], [cx - 8, cy]], '#f4c258', 0.3);
  g.rect(cx - 2, cy - 2, 4, 4, '#7ef6e5', 0.55);

  register(scene, 'sanctum_ring', g.blitTo(720, 720));
}

function drawBrazierFrame(frameB: boolean): HTMLCanvasElement {
  const g = makePixelGrid(32, 38);
  // Base pedestal
  g.rect(7, 30, 18, 5, '#3b334f');
  g.rect(8, 30, 16, 1, '#584e73');
  g.rect(10, 23, 12, 8, '#4a4161');
  g.rect(11, 24, 3, 6, '#655a80'); // stone highlight
  g.rect(13, 25, 6, 4, '#241c38'); // recessed emblem
  g.rect(15, 26, 2, 2, '#f4c258'); // gold inlay

  // Wide wrought-iron fire bowl
  g.poly([[4, 15], [28, 15], [24, 24], [8, 24]], '#2d263d');
  g.rect(4, 15, 24, 2, '#f4c258'); // gold rim
  g.rect(6, 17, 20, 2, '#473d5e');

  // Coals
  g.rect(8, 14, 16, 2, '#8b261d');
  g.rect(10, 13, 12, 2, '#d94826');

  // Crackling pixel flame (alternates between two lively shapes!)
  const lean = frameB ? 1 : -1;
  g.poly([[9, 15], [16 + lean, 3], [23, 15]], '#ff6b2b');
  g.poly([[11, 15], [16 - lean, 6], [21, 15]], '#ffd166');
  g.poly([[14, 15], [16 + lean, 10], [18, 15]], '#fffbe6');
  g.px(10 + (frameB ? 2 : 0), 6, '#ffd166');
  g.px(22 - (frameB ? 2 : 0), 8, '#ff7b29');

  g.outline(INK);
  return g.blitTo(128, 152);
}

function buildArenaLandmarks(scene: Phaser.Scene): void {
  // 1. Animated pixel sanctuary braziers (keep loaded PNGs!)
  if (!hasLoaded(scene, 'arena_brazier')) {
    register(scene, 'arena_brazier', drawBrazierFrame(false));
    register(scene, 'arena_brazier_b', drawBrazierFrame(true));
  }

  // 2. Ornate carved stone rune medallion (64x64 native -> 2x = 128x128)
  {
    const g = makePixelGrid(64, 64);
    g.ellipse(32, 32, 27, 27, '#1a1229');
    g.ellipse(32, 32, 25, 25, '#2b2042');
    g.ellipse(30, 30, 22, 22, '#3a2c59', 0.6);
    g.ring(32, 32, 23, 23, 3, '#584878');
    g.ring(32, 32, 24.5, 24.5, 1.2, '#140e21');
    g.ring(32, 32, 18.5, 18.5, 2, '#c88f2d', 0.85);
    g.ring(32, 32, 17.5, 17.5, 1, '#f4c258', 0.9);
    // 8 carved compass notches
    for (let i = 0; i < 8; i++) {
      const a = (i * Math.PI) / 4;
      g.rect(32 + Math.cos(a) * 21 - 1, 32 + Math.sin(a) * 21 - 1, 3, 3, i % 2 === 0 ? '#ffe79e' : '#2dd4bf');
      g.line(32 + Math.cos(a) * 14, 32 + Math.sin(a) * 14, 32 + Math.cos(a) * 18, 32 + Math.sin(a) * 18, '#1b142b', 1);
    }
    // Recessed octagonal stone well + glowing faceted turquoise diamond
    g.poly([[32, 14], [50, 32], [32, 50], [14, 32]], '#171026');
    g.poly([[32, 17], [47, 32], [32, 47], [17, 32]], '#261b3d');
    g.poly([[32, 20], [44, 32], [32, 44], [20, 32]], '#0f766e');
    g.poly([[32, 22], [41, 32], [32, 41], [23, 32]], '#2dd4bf');
    g.poly([[32, 22], [37, 29], [32, 32], [27, 29]], '#a7f3d0');
    g.rect(30, 29, 4, 4, '#fff9e6');
    g.outline(INK);
    register(scene, 'arena_rune_stone', g.blitTo(128, 128));
  }

  // 3. Player ground arcane rune ring (crisp pixel ring rotated slowly beneath boots)
  {
    const g = makePixelGrid(36, 36);
    g.ring(18, 18, 15.5, 15.5, 1.5, '#ffffff', 0.85);
    g.ring(18, 18, 11.5, 11.5, 1, '#ffffff', 0.45);
    for (let i = 0; i < 6; i++) {
      const a = (i * Math.PI) / 3;
      const a2 = ((i + 1) * Math.PI) / 3;
      g.line(18 + Math.cos(a) * 14, 18 + Math.sin(a) * 14, 18 + Math.cos(a2) * 14, 18 + Math.sin(a2) * 14, '#ffffff', 1, 0.5);
      g.rect(18 + Math.cos(a) * 15 - 1, 18 + Math.sin(a) * 15 - 1, 2, 2, '#ffffff');
    }
    register(scene, 'player_rune_ring', g.blitTo(144, 144));
  }
}

function buildExtraSpellTextures(scene: Phaser.Scene): void {
  // 1. Frost Lance (pixel crystal spear pointing +X)
  if (!hasLoaded(scene, 'spell_ice')) {
    const g = makePixelGrid(28, 14);
    g.poly([[2, 7], [10, 3], [26, 7], [10, 11]], '#0284c7');
    g.poly([[5, 7], [11, 4], [24, 7], [11, 10]], '#38bdf8');
    g.line(6, 6, 22, 7, '#e0f2fe');
    g.px(11, 3, '#ffffff');
    g.px(14, 5, '#ffffff');
    g.outline('#0c2940');
    register(scene, 'spell_ice', g.blitTo(96, 48));
  }

  // 2. Heavy Cracked Runic Boulder — reuse lush handcrafted PNG spell_earth if loaded!
  if (hasLoaded(scene, 'spell_earth')) {
    const srcImg = scene.textures.get('spell_earth').getSourceImage() as HTMLImageElement | HTMLCanvasElement;
    const [bc, bctx] = makeCanvas(128, 128);
    bctx.imageSmoothingEnabled = false;
    bctx.drawImage(srcImg, 0, 0, 128, 128);
    register(scene, 'spell_boulder', bc);
  } else {
    const g = makePixelGrid(32, 32);
    g.ellipse(16, 16, 12, 11.5, '#594a42');
    g.ellipse(14.5, 13.5, 9, 7.5, '#7c685a');
    g.ellipse(12, 10.5, 5, 3, '#9c8675');
    g.line(9, 12, 15, 19, '#241b1a');
    g.line(15, 17, 23, 14, '#241b1a');
    g.line(15, 19, 18, 25, '#241b1a');
    g.rect(14, 14, 3, 3, '#4ade80'); // glowing earth rune
    g.px(15, 15, '#bbf7d0');
    g.outline(INK);
    register(scene, 'spell_boulder', g.blitTo(128, 128));
  }

  // 3. Long Blazing Pixel Spear (+X)
  if (!hasLoaded(scene, 'spell_spear')) {
    const g = makePixelGrid(42, 14);
    g.rect(2, 6, 28, 2, '#f4c258');
    g.rect(4, 6, 24, 1, '#fff8dc');
    g.poly([[27, 2], [40, 7], [27, 12], [30, 7]], '#ff7b29');
    g.poly([[29, 4], [38, 7], [29, 10], [31, 7]], '#ffd166');
    g.rect(31, 6, 6, 2, '#ffffff');
    g.poly([[2, 7], [9, 3], [7, 7], [9, 11]], '#f4c258');
    g.outline(INK);
    register(scene, 'spell_spear', g.blitTo(168, 56));
  }

  // 4. Stepped Pixel Energy Beam (origin left-center)
  {
    const g = makePixelGrid(64, 12);
    g.rect(0, 1, 64, 10, '#ffffff', 0.35);
    g.rect(0, 3, 64, 6, '#ffffff', 0.72);
    g.rect(0, 4, 64, 4, '#ffffff', 1);
    for (let x = 2; x < 62; x += 6) {
      g.px(x, 0, '#ffffff', 0.55);
      g.px(x + 3, 11, '#ffffff', 0.55);
    }
    register(scene, 'spell_beam', g.blitTo(256, 48));
  }

  // 5. Magma Mortar Bomb
  if (!hasLoaded(scene, 'spell_mortar')) {
    const g = makePixelGrid(24, 24);
    g.ellipse(12, 12, 8.5, 8.5, '#3b242a');
    g.ellipse(11, 10.5, 6.2, 5.5, '#593438');
    g.line(7, 13, 17, 11, '#ff6b2b', 2);
    g.line(12, 6, 13, 18, '#ffd166', 1);
    g.rect(11, 11, 3, 2, '#fffbe6');
    g.outline(INK);
    register(scene, 'spell_mortar', g.blitTo(84, 84));
  }

  // 6. Lingering Pixel Steam/Vapor Cloud
  {
    const g = makePixelGrid(44, 44);
    g.ellipse(22, 22, 18, 16, '#ffffff', 0.25, true);
    g.ellipse(16, 22, 10, 9, '#ffffff', 0.38, false);
    g.ellipse(27, 20, 10, 8.5, '#ffffff', 0.35, false);
    g.ellipse(22, 15, 9, 8, '#ffffff', 0.42, false);
    g.ellipse(21, 26, 11, 7.5, '#ffffff', 0.32, false);
    g.ellipse(22, 20, 10, 7, '#ffffff', 0.55, true);
    register(scene, 'zone_cloud', g.blitTo(200, 200));
  }

  // 7. Swirling Pixel Cyclone Vortex
  {
    const g = makePixelGrid(44, 44);
    for (let arm = 0; arm < 3; arm++) {
      const base = (arm * Math.PI * 2) / 3;
      for (let t = 0; t < 30; t++) {
        const frac = t / 29;
        const ang = base + frac * Math.PI * 1.9;
        const rad = 3 + frac * 17;
        const x = 22 + Math.cos(ang) * rad;
        const y = 22 + Math.sin(ang) * rad;
        g.rect(x - 1, y - 1, t > 18 ? 2 : 3, t > 18 ? 2 : 3, '#ffffff', 0.78 - frac * 0.42);
      }
    }
    g.ring(22, 22, 5, 5, 1.5, '#ffffff', 0.8);
    g.rect(21, 21, 2, 2, '#ffffff');
    register(scene, 'zone_vortex', g.blitTo(200, 200));
  }

  // 8. Jagged Pixel Chain Lightning Strip
  {
    const g = makePixelGrid(64, 14);
    const pts: [number, number][] = [
      [0, 7], [8, 3], [15, 10], [23, 2], [32, 9], [41, 3], [49, 10], [56, 5], [64, 7],
    ];
    for (let i = 0; i < pts.length - 1; i++) {
      g.line(pts[i][0], pts[i][1], pts[i + 1][0], pts[i + 1][1], '#ffffff', 3, 0.42);
      g.line(pts[i][0], pts[i][1], pts[i + 1][0], pts[i + 1][1], '#ffffff', 1, 1);
    }
    register(scene, 'spell_lightning', g.blitTo(256, 56));
  }

  // 9. Orbiting 4-Point Pixel Runic Glaive
  if (!hasLoaded(scene, 'spell_orbit_blade')) {
    const g = makePixelGrid(28, 28);
    for (let i = 0; i < 4; i++) {
      const a = (i * Math.PI) / 2;
      const tipX = 14 + Math.cos(a) * 12;
      const tipY = 14 + Math.sin(a) * 12;
      const sideX = 14 + Math.cos(a + 0.65) * 5;
      const sideY = 14 + Math.sin(a + 0.65) * 5;
      const backX = 14 + Math.cos(a - 0.35) * 4;
      const backY = 14 + Math.sin(a - 0.35) * 4;
      g.poly([[tipX, tipY], [sideX, sideY], [14, 14], [backX, backY]], '#d0f7ff');
      g.line(14, 14, tipX, tipY, '#ffffff');
    }
    g.ellipse(14, 14, 3.8, 3.8, '#261a3d');
    g.rect(13, 13, 2, 2, '#f4c258');
    g.outline(INK);
    register(scene, 'spell_orbit_blade', g.blitTo(96, 96));
  }

  // 10. Erupting Pixel Seismic Fissure Spikes
  if (!hasLoaded(scene, 'spell_fissure')) {
    const g = makePixelGrid(32, 32);
    g.ellipse(16, 23, 12, 4, '#241a18', 0.85);
    g.poly([[5, 23], [9, 10], [13, 23]], '#8a94a6');
    g.poly([[19, 23], [23, 11], [27, 23]], '#8a94a6');
    g.poly([[10, 24], [16, 3], [22, 24]], '#cfd8e3');
    g.poly([[12, 23], [16, 5], [16, 23]], '#ffffff');
    g.line(9, 12, 9, 21, '#f8fafc');
    g.outline(INK);
    register(scene, 'spell_fissure', g.blitTo(128, 128));
  }

  // 11. Pixel Meteor Floor Telegraph Sigil
  {
    const g = makePixelGrid(40, 40);
    g.ring(20, 20, 17, 17, 1.8, '#ff7b29', 0.88);
    g.ring(20, 20, 12, 12, 1, '#ffd166', 0.65);
    for (let i = 0; i < 4; i++) {
      const a = (i * Math.PI) / 2;
      g.line(20 + Math.cos(a) * 6, 20 + Math.sin(a) * 6, 20 + Math.cos(a) * 18, 20 + Math.sin(a) * 18, '#ffd166', 1, 0.78);
    }
    g.rect(18, 18, 4, 4, '#fffbe6');
    register(scene, 'spell_meteor_sigil', g.blitTo(160, 160));
  }
}

function drawChargerFrame(frameB: boolean): HTMLCanvasElement {
  // Armored horned beetle-boar knight facing +X
  const g = makePixelGrid(36, 36);
  const legShift = frameB ? 2 : -1;

  // Armored stubby legs
  g.rect(10 + legShift, 25, 4, 5, '#3b242c');
  g.rect(20 - legShift, 25, 4, 5, '#3b242c');

  // Bulky hunched obsidian armor torso
  g.ellipse(17, 19, 11, 9.5, '#3d2a40');
  g.ellipse(16, 17, 9, 7, '#5c3f5e');
  g.rect(11, 12, 8, 2, '#866287'); // armor highlight
  // Gold shoulder pauldrons & chest trim
  g.rect(13, 19, 8, 3, '#c88f44');
  g.rect(14, 19, 6, 1, '#f4c258');

  // Heavy iron helmet facing +X with blazing visor slit
  g.rect(21, 12, 9, 10, '#2c2233');
  g.rect(22, 13, 7, 2, '#5a4d66');
  g.rect(24, 16, 6, 2, '#ff6b35');
  g.rect(26, 16, 3, 1, '#fff3b0');

  // Forward-swept ivory battering horns
  g.poly([[23, 12], [33, 6], [28, 13]], '#f2d675');
  g.poly([[23, 21], [34, 24], [28, 20]], '#f2d675');
  g.px(32, 7, '#ffffff');
  g.px(33, 23, '#ffffff');

  g.outline(INK);
  return g.blitTo(120, 120);
}

function drawEliteFrame(frameB: boolean): HTMLCanvasElement {
  // Crowned obsidian warlock-golem with floating rune shoulders & blazing core
  const g = makePixelGrid(44, 44);
  const bob = frameB ? -1 : 1;

  // Floating gold rune pauldrons
  g.rect(4, 14 - bob, 7, 9, '#4c3266');
  g.rect(5, 15 - bob, 5, 2, '#f4c258');
  g.rect(33, 14 - bob, 7, 9, '#4c3266');
  g.rect(34, 15 - bob, 5, 2, '#f4c258');

  // Massive draped cloak & armor body
  g.poly([[11, 14 + bob], [33, 14 + bob], [36, 37 + bob], [29, 34 + bob], [22, 39 + bob], [15, 34 + bob], [8, 37 + bob]], '#321e4a');
  g.poly([[13, 15 + bob], [31, 15 + bob], [31, 33 + bob], [13, 33 + bob]], '#4f3170');
  g.rect(19, 17 + bob, 6, 18, '#c88f44'); // gold tabard

  // Glowing crimson core gem on chest
  g.ellipse(22, 23 + bob, 4, 4, '#240f24');
  g.rect(20, 21 + bob, 4, 4, '#ff2a5f');
  g.rect(21, 22 + bob, 2, 2, '#ffd6e0');

  // Armored horned head + golden crown
  g.rect(15, 9 + bob, 14, 9, '#241733');
  g.poly([[14, 9 + bob], [15, 3 + bob], [19, 8 + bob], [22, 2 + bob], [25, 8 + bob], [29, 3 + bob], [30, 9 + bob]], '#f4c258');
  g.px(22, 4 + bob, '#fff8dc');

  // Twin burning magenta eyes
  g.rect(17, 13 + bob, 3, 2, '#ff4d6d');
  g.rect(24, 13 + bob, 3, 2, '#ff4d6d');
  g.px(18, 13 + bob, '#ffffff');
  g.px(25, 13 + bob, '#ffffff');

  g.outline(INK);
  return g.blitTo(152, 152);
}

function buildMilestone3Textures(scene: Phaser.Scene): void {
  if (!hasLoaded(scene, 'enemy_charger')) {
    register(scene, 'enemy_charger', drawChargerFrame(false));
    register(scene, 'enemy_charger_b', drawChargerFrame(true));
  }
  if (!hasLoaded(scene, 'enemy_elite')) {
    register(scene, 'enemy_elite', drawEliteFrame(false));
    register(scene, 'enemy_elite_b', drawEliteFrame(true));
  }

  // Telegraph Charge Line (pixel dashed arrow warning strip)
  {
    const g = makePixelGrid(64, 9);
    g.rect(0, 1, 64, 7, '#ff3366', 0.25);
    g.rect(0, 3, 64, 3, '#ff6b8b', 0.72);
    for (let x = 4; x < 60; x += 8) {
      g.rect(x, 4, 4, 1, '#ffffff', 0.92);
    }
    register(scene, 'telegraph_line', g.blitTo(256, 36));
  }

  // Shrine Obelisk (Altar of Transmutation)
  if (!hasLoaded(scene, 'shrine_obelisk')) {
    const g = makePixelGrid(32, 38);
    g.rect(6, 31, 20, 5, '#3b334f');
    g.rect(8, 28, 16, 4, '#544a6e');
    g.poly([[16, 3], [24, 14], [21, 29], [11, 29], [8, 14]], '#2d2445');
    g.poly([[16, 5], [22, 14], [19, 28], [13, 28], [10, 14]], '#1b4958');
    g.poly([[16, 6], [20, 14], [16, 23], [12, 14]], '#2dd4bf');
    g.rect(15, 11, 2, 7, '#fef08a');
    g.rect(15, 10, 2, 2, '#ffffff');
    g.rect(10, 28, 12, 2, '#f4c258');
    g.outline(INK);
    register(scene, 'shrine_obelisk', g.blitTo(128, 152));
  }

  // Shrine Ground Ring
  {
    const g = makePixelGrid(56, 56);
    g.ellipse(28, 28, 25, 25, '#2dd4bf', 0.08, true);
    g.ring(28, 28, 24, 24, 1.8, '#2dd4bf', 0.65);
    g.ring(28, 28, 19, 19, 1, '#f4c258', 0.55);
    for (let i = 0; i < 8; i++) {
      const a = (i * Math.PI) / 4;
      g.rect(28 + Math.cos(a) * 24 - 1, 28 + Math.sin(a) * 24 - 1, 2, 2, '#fef08a');
    }
    register(scene, 'shrine_ring', g.blitTo(220, 220));
  }

  // Shrine Pointer Arrow
  {
    const g = makePixelGrid(16, 16);
    g.poly([[2, 4], [14, 8], [2, 12], [5, 8]], '#f4c258');
    g.poly([[5, 6], [12, 8], [5, 10]], '#fff3b0');
    g.outline(INK);
    register(scene, 'shrine_arrow', g.blitTo(64, 64));
  }
}

function drawBossFrame(frameB: boolean): HTMLCanvasElement {
  // Final Boss: The Archon of Ash & Glass (64x64 handcrafted pixel grid -> 3x = 192x192)
  const g = makePixelGrid(64, 64);
  const bob = frameB ? -1 : 1;

  // Shattered stained-glass halo ring behind head
  g.ring(32, 21 + bob, 20, 20, 2.2, '#f4c258', 0.85);
  const shardCols = ['#ff4d6d', '#2dd4bf', '#c084fc', '#fde047', '#38bdf8', '#fb923c', '#ff4d6d', '#2dd4bf'];
  for (let i = 0; i < 8; i++) {
    const a = (i * Math.PI) / 4 + (frameB ? 0.08 : -0.08);
    const sx = 32 + Math.cos(a) * 22;
    const sy = 21 + bob + Math.sin(a) * 22;
    g.poly([
      [sx + Math.cos(a) * 5, sy + Math.sin(a) * 5],
      [sx + Math.cos(a + 1.8) * 3, sy + Math.sin(a + 1.8) * 3],
      [sx + Math.cos(a - 1.8) * 3, sy + Math.sin(a - 1.8) * 3],
    ], shardCols[i]);
  }

  // Towering tattered obsidian mantle & ash robes
  g.poly([
    [12, 26 + bob], [52, 26 + bob], [57, 56 + bob], [48, 51 + bob],
    [41, 60 + bob], [32, 54 + bob], [23, 60 + bob], [16, 51 + bob], [7, 56 + bob],
  ], '#241436');
  g.poly([[16, 27 + bob], [48, 27 + bob], [50, 50 + bob], [14, 50 + bob]], '#3f235c');
  g.rect(28, 27 + bob, 8, 26, '#c88f44'); // antique gold sash
  g.rect(29, 27 + bob, 6, 24, '#f4c258');

  // Floating glass gauntlets on left & right
  const gx = frameB ? 1 : 0;
  g.rect(4 - gx, 28 - bob, 9, 12, '#3d2554');
  g.rect(6 - gx, 30 - bob, 5, 6, '#ff4d6d');
  g.rect(51 + gx, 28 - bob, 9, 12, '#3d2554');
  g.rect(53 + gx, 30 - bob, 5, 6, '#2dd4bf');

  // Heavy gold-rimmed pauldrons
  g.poly([[11, 24 + bob], [23, 21 + bob], [21, 31 + bob], [9, 30 + bob]], '#513173');
  g.poly([[53, 24 + bob], [41, 21 + bob], [43, 31 + bob], [55, 30 + bob]], '#513173');
  g.line(11, 24 + bob, 23, 21 + bob, '#f4c258', 2);
  g.line(53, 24 + bob, 41, 21 + bob, '#f4c258', 2);

  // Blazing stained-glass chest heart
  g.poly([[32, 31 + bob], [39, 38 + bob], [32, 46 + bob], [25, 38 + bob]], '#1c0c24');
  g.poly([[32, 33 + bob], [37, 38 + bob], [32, 44 + bob], [27, 38 + bob]], '#ff2a5f');
  g.rect(30, 36 + bob, 4, 4, '#ffd6e0');
  g.rect(31, 37 + bob, 2, 2, '#ffffff');

  // Porcelain-ash mask & grand 5-point crown
  g.poly([[23, 14 + bob], [41, 14 + bob], [39, 27 + bob], [32, 30 + bob], [25, 27 + bob]], '#e2dce8');
  g.poly([[25, 16 + bob], [39, 16 + bob], [32, 28 + bob]], '#c4b8d1');
  // Grand golden crown
  g.poly([
    [22, 15 + bob], [21, 6 + bob], [27, 12 + bob], [32, 3 + bob],
    [37, 12 + bob], [43, 6 + bob], [42, 15 + bob],
  ], '#f4c258');
  g.rect(31, 6 + bob, 2, 3, '#fff9db');
  g.rect(25, 10 + bob, 2, 2, '#2dd4bf');
  g.rect(37, 10 + bob, 2, 2, '#ff4d6d');

  // Three blazing void eyes on mask
  g.rect(26, 19 + bob, 4, 3, '#170a20');
  g.rect(34, 19 + bob, 4, 3, '#170a20');
  g.rect(27, 20 + bob, 2, 1, '#ff1744');
  g.rect(35, 20 + bob, 2, 1, '#ff1744');
  g.rect(31, 15 + bob, 2, 3, '#2dd4bf');
  g.px(32, 16 + bob, '#ffffff');

  g.outline(INK);
  return g.blitTo(192, 192);
}

function buildBossTexture(scene: Phaser.Scene): void {
  register(scene, 'enemy_boss', drawBossFrame(false));
  register(scene, 'enemy_boss_b', drawBossFrame(true));
}

function drawDragonHead(): HTMLCanvasElement {
  // Handcrafted 32x32 pixel-art horned elemental dragon head facing East (+X), scaled 3x -> 96x96.
  // Built in bright ivory/silver tones so Phaser setTint() renders Fire, Frost, Storm, and Frostfire dragons vividly!
  const g = makePixelGrid(32, 32);

  // Swept-back twin horns (pale gold/ivory so tinting keeps luminous crests)
  g.poly([[6, 5], [14, 9], [12, 13], [3, 9]], '#cbd5e1');
  g.line(5, 6, 13, 10, '#ffffff', 1);
  g.poly([[6, 26], [14, 22], [12, 18], [3, 22]], '#cbd5e1');
  g.line(5, 25, 13, 21, '#ffffff', 1);

  // Flared cheek crest & mane fins
  g.poly([[8, 9], [16, 8], [15, 23], [8, 22], [5, 16]], '#94a3b8');
  g.poly([[10, 10], [18, 10], [18, 21], [10, 21]], '#e2e8f0');

  // Sculpted dragon snout & upper jaw
  g.poly([[14, 10], [28, 13], [30, 16], [28, 19], [14, 21]], '#f8fafc');
  g.poly([[15, 11], [27, 14], [27, 17], [15, 18]], '#ffffff');
  // Subtle lower jaw shadow
  g.rect(16, 19, 10, 2, '#94a3b8');

  // Snout ridge scales & nostrils
  g.rect(18, 15, 8, 2, '#e2e8f0');
  g.px(26, 14, '#334155');
  g.px(26, 17, '#334155');

  // Fierce glowing eyes (dark socket + brilliant bright white core)
  g.rect(16, 11, 4, 3, '#1e1b4b');
  g.rect(17, 12, 2, 1, '#ffffff');
  g.rect(16, 18, 4, 3, '#1e1b4b');
  g.rect(17, 19, 2, 1, '#ffffff');

  // Forehead rune diamond
  g.poly([[12, 16], [15, 13], [17, 16], [15, 19]], '#ffffff');

  // Crisp fangs along jaw edge
  g.px(22, 19, '#ffffff');
  g.px(25, 19, '#ffffff');

  g.outline(INK);
  return g.blitTo(96, 96);
}

function drawDragonSegment(): HTMLCanvasElement {
  // 22x22 pixel-art scaled dragon body segment with dorsal fin spikes -> 3x = 66x66
  const g = makePixelGrid(22, 22);

  // Side flame/scale fins
  g.poly([[8, 2], [14, 5], [10, 8], [5, 5]], '#cbd5e1');
  g.poly([[8, 19], [14, 16], [10, 13], [5, 16]], '#cbd5e1');

  // Core armored oval body
  g.ellipse(11, 11, 8, 6.5, '#cbd5e1');
  g.ellipse(11, 10.5, 6.5, 5, '#f1f5f9');
  g.ellipse(12, 10.5, 4.5, 3, '#ffffff');

  // Dorsal spine chevron ridge
  g.line(7, 11, 15, 11, '#ffffff', 2);
  g.px(10, 8, '#94a3b8');
  g.px(10, 14, '#94a3b8');
  g.px(14, 9, '#94a3b8');
  g.px(14, 13, '#94a3b8');

  g.outline(INK);
  return g.blitTo(66, 66);
}

function buildDragonTextures(scene: Phaser.Scene): void {
  register(scene, 'spell_dragon_head', drawDragonHead());
  register(scene, 'spell_dragon_seg', drawDragonSegment());
}

