import {
  CORE_RADIUS,
  DANGER_GRACE_SECONDS,
  DANGER_RADIUS,
  distPointToSegment,
  OrbitalEngine,
  SPAWN_RADIUS,
} from './engine';
import { ORB_VISUALS } from './themes';
import { Orb, OrbElement, OrbSpecialKind, ThemeSpec } from './types';

interface BgStar {
  nx: number;
  ny: number;
  r: number;
  phase: number;
  speed: number;
}

const BG_STARS: BgStar[] = Array.from({ length: 68 }, (_, idx) => {
  const s1 = Math.sin(idx * 12.9898) * 43758.5453;
  const s2 = Math.sin(idx * 78.233 + 1.7) * 24634.6345;
  const s3 = Math.sin(idx * 45.164 + 3.1) * 19532.1112;
  return {
    nx: s1 - Math.floor(s1),
    ny: s2 - Math.floor(s2),
    r: 0.8 + (s3 - Math.floor(s3)) * 1.4,
    phase: idx * 0.85,
    speed: 0.9 + (idx % 5) * 0.35,
  };
});

export interface TouchFeedbackState {
  active: boolean;
  mode: 'none' | 'rotate' | 'repel';
  wx: number;
  wy: number;
  spinDir: number;
}

export interface RenderOptions {
  colorblindMode?: boolean;
  reducedMotion?: boolean;
  touchFeedback?: TouchFeedbackState | null;
}

export interface ArenaTransform {
  cx: number;
  cy: number;
  scale: number;
  width: number;
  height: number;
}

export function computeArenaTransform(width: number, height: number): ArenaTransform {
  const minDim = Math.min(width, height);
  const scale = Math.max(0.5, (minDim * 0.47) / 184);
  return {
    cx: width * 0.5,
    cy: height * 0.5,
    scale,
    width,
    height,
  };
}

// Offscreen caches for 60fps mobile & software-renderer speed (zero per-frame gradient allocations)
let cachedBgCanvas: HTMLCanvasElement | null = null;
let cachedBgKey = '';

const ORB_SPRITE_SIZE = 128; // High-DPI sprite sheet size per orb
const ORB_SPRITE_DRAW_RATIO = 1.6; // Sprite covers 1.6x orb radius including soft halo
const orbSpriteCache = new Map<string, HTMLCanvasElement>();

function getBackdropCanvas(width: number, height: number, theme: ThemeSpec): HTMLCanvasElement {
  const w = Math.max(1, Math.round(width));
  const h = Math.max(1, Math.round(height));
  const key = `${w}x${h}:${theme.id}`;
  if (cachedBgCanvas && cachedBgKey === key) {
    return cachedBgCanvas;
  }

  const off = cachedBgCanvas ?? document.createElement('canvas');
  off.width = w;
  off.height = h;
  const octx = off.getContext('2d', { alpha: false });
  if (octx) {
    const cx = w * 0.5;
    const cy = h * 0.5;
    const bgGrad = octx.createRadialGradient(cx, cy, 10, cx, cy, Math.max(w, h) * 0.72);
    bgGrad.addColorStop(0, theme.bgInner);
    bgGrad.addColorStop(0.52, theme.bgAccent);
    bgGrad.addColorStop(1, theme.bgOuter);
    octx.fillStyle = bgGrad;
    octx.fillRect(0, 0, w, h);

    // Subtle static nebula vignette & base stars baked into backdrop
    octx.fillStyle = theme.starTint;
    for (let i = 0; i < BG_STARS.length; i++) {
      const star = BG_STARS[i];
      octx.globalAlpha = 0.22 + (i % 4) * 0.08;
      octx.beginPath();
      octx.arc(star.nx * w, star.ny * h, star.r, 0, Math.PI * 2);
      octx.fill();
    }
    octx.globalAlpha = 1;
  }

  cachedBgCanvas = off;
  cachedBgKey = key;
  return off;
}

function getOrbSprite(
  element: OrbElement,
  isSupernova: boolean,
  special: OrbSpecialKind = 'none',
  colorblindMode = false
): HTMLCanvasElement {
  const key =
    special !== 'none'
      ? `special:${special}`
      : `${element}:${isSupernova ? 'star' : 'std'}:${colorblindMode ? 'cb' : 'std'}`;
  const existing = orbSpriteCache.get(key);
  if (existing) return existing;

  const canvas = document.createElement('canvas');
  canvas.width = ORB_SPRITE_SIZE;
  canvas.height = ORB_SPRITE_SIZE;
  const ctx = canvas.getContext('2d');
  if (!ctx) return canvas;

  const half = ORB_SPRITE_SIZE / 2;
  const r = half / ORB_SPRITE_DRAW_RATIO;
  ctx.translate(half, half);

  if (special === 'obsidian') {
    // Heavy volcanic obsidian lock orb with metallic bronze straps
    const auraR = r * 1.32;
    const aura = ctx.createRadialGradient(0, 0, r * 0.5, 0, 0, auraR);
    aura.addColorStop(0, 'rgba(245, 158, 11, 0.25)');
    aura.addColorStop(1, 'rgba(0, 0, 0, 0)');
    ctx.fillStyle = aura;
    ctx.beginPath();
    ctx.arc(0, 0, auraR, 0, Math.PI * 2);
    ctx.fill();

    const grad = ctx.createRadialGradient(-r * 0.3, -r * 0.32, r * 0.08, 0, 0, r);
    grad.addColorStop(0, '#78716c');
    grad.addColorStop(0.38, '#3f3a36');
    grad.addColorStop(0.8, '#1c1917');
    grad.addColorStop(1, '#09090b');
    ctx.fillStyle = grad;
    ctx.beginPath();
    ctx.arc(0, 0, r, 0, Math.PI * 2);
    ctx.fill();

    // Metallic cross-lock bands
    ctx.save();
    ctx.beginPath();
    ctx.arc(0, 0, r - 1, 0, Math.PI * 2);
    ctx.clip();
    ctx.strokeStyle = 'rgba(217, 154, 62, 0.72)';
    ctx.lineWidth = 4.5;
    ctx.beginPath();
    ctx.moveTo(-r, -r);
    ctx.lineTo(r, r);
    ctx.moveTo(r, -r);
    ctx.lineTo(-r, r);
    ctx.stroke();
    ctx.restore();

    // Heavy metallic rim
    ctx.strokeStyle = '#d97706';
    ctx.lineWidth = 2.8;
    ctx.beginPath();
    ctx.arc(0, 0, r, 0, Math.PI * 2);
    ctx.stroke();

    // Center padlock seal glyph
    const s = r * 0.34;
    ctx.fillStyle = '#fef3c7';
    ctx.strokeStyle = '#92400e';
    ctx.lineWidth = 2.2;
    ctx.beginPath();
    ctx.arc(0, -s * 0.45, s * 0.55, Math.PI, 0);
    ctx.stroke();
    ctx.fillRect(-s * 0.75, -s * 0.42, s * 1.5, s * 1.2);
    ctx.strokeRect(-s * 0.75, -s * 0.42, s * 1.5, s * 1.2);

    orbSpriteCache.set(key, canvas);
    return canvas;
  }

  if (special === 'prism') {
    // Iridescent Prismatic Wild crystal sphere
    const auraR = r * 1.58;
    const aura = ctx.createRadialGradient(0, 0, r * 0.35, 0, 0, auraR);
    aura.addColorStop(0, 'rgba(240, 171, 252, 0.72)');
    aura.addColorStop(0.55, 'rgba(56, 189, 248, 0.36)');
    aura.addColorStop(1, 'rgba(0, 0, 0, 0)');
    ctx.fillStyle = aura;
    ctx.beginPath();
    ctx.arc(0, 0, auraR, 0, Math.PI * 2);
    ctx.fill();

    const grad = ctx.createLinearGradient(-r, -r, r, r);
    grad.addColorStop(0, '#fff5f8');
    grad.addColorStop(0.24, '#f472b6');
    grad.addColorStop(0.48, '#38bdf8');
    grad.addColorStop(0.74, '#34d399');
    grad.addColorStop(1, '#fbbf24');
    ctx.fillStyle = grad;
    ctx.beginPath();
    ctx.arc(0, 0, r, 0, Math.PI * 2);
    ctx.fill();

    // Inner bright glass highlight
    const spec = ctx.createRadialGradient(-r * 0.3, -r * 0.32, r * 0.05, 0, 0, r * 0.92);
    spec.addColorStop(0, 'rgba(255, 255, 255, 0.92)');
    spec.addColorStop(0.42, 'rgba(255, 255, 255, 0.14)');
    spec.addColorStop(1, 'rgba(15, 23, 42, 0.38)');
    ctx.fillStyle = spec;
    ctx.beginPath();
    ctx.arc(0, 0, r, 0, Math.PI * 2);
    ctx.fill();

    ctx.strokeStyle = '#ffffff';
    ctx.lineWidth = 2.8;
    ctx.stroke();

    // Faceted wild star-diamond glyph
    const s = r * 0.48;
    ctx.fillStyle = '#ffffff';
    ctx.beginPath();
    for (let i = 0; i < 6; i++) {
      const rad = i % 2 === 0 ? s : s * 0.46;
      const a = (i / 6) * Math.PI * 2 - Math.PI / 2;
      if (i === 0) ctx.moveTo(Math.cos(a) * rad, Math.sin(a) * rad);
      else ctx.lineTo(Math.cos(a) * rad, Math.sin(a) * rad);
    }
    ctx.closePath();
    ctx.fill();

    orbSpriteCache.set(key, canvas);
    return canvas;
  }

  const vis = ORB_VISUALS[element];

  // Soft outer glow halo
  const auraR = r * (isSupernova ? 1.58 : 1.48);
  const aura = ctx.createRadialGradient(0, 0, r * 0.4, 0, 0, auraR);
  aura.addColorStop(0, isSupernova ? 'rgba(255, 232, 130, 0.75)' : vis.glow);
  aura.addColorStop(1, 'rgba(0, 0, 0, 0)');
  ctx.fillStyle = aura;
  ctx.beginPath();
  ctx.arc(0, 0, auraR, 0, Math.PI * 2);
  ctx.fill();

  // Glossy 3D spherical body
  const grad = ctx.createRadialGradient(-r * 0.34, -r * 0.36, r * 0.08, 0, 0, r);
  grad.addColorStop(0, isSupernova ? '#ffffff' : vis.highlight);
  grad.addColorStop(0.32, vis.core);
  grad.addColorStop(0.76, vis.mid);
  grad.addColorStop(1, vis.rim);
  ctx.fillStyle = grad;
  ctx.beginPath();
  ctx.arc(0, 0, r, 0, Math.PI * 2);
  ctx.fill();

  // Crisp outer rim definition
  ctx.strokeStyle = isSupernova ? '#fff3b8' : 'rgba(255, 255, 255, 0.42)';
  ctx.lineWidth = isSupernova ? 3.2 : 2.0;
  ctx.stroke();

  // Distinct inner elemental geometric glyph (enhanced high-contrast medallion in colorblind mode)
  if (isSupernova) {
    drawSupernovaGlyph(ctx, r * 0.56);
  } else if (colorblindMode) {
    ctx.save();
    ctx.fillStyle = 'rgba(6, 10, 22, 0.72)';
    ctx.beginPath();
    ctx.arc(0, 0, r * 0.64, 0, Math.PI * 2);
    ctx.fill();
    ctx.restore();
    drawElementGlyph(ctx, element, r * 0.52, true);
  } else {
    drawElementGlyph(ctx, element, r * 0.44, false);
  }

  // Glossy upper-left specular highlight
  ctx.fillStyle = 'rgba(255, 255, 255, 0.54)';
  ctx.beginPath();
  ctx.ellipse(-r * 0.32, -r * 0.36, r * 0.28, r * 0.15, -Math.PI / 4, 0, Math.PI * 2);
  ctx.fill();

  // Subtle bottom-right bounce rim
  ctx.strokeStyle = 'rgba(255, 255, 255, 0.24)';
  ctx.lineWidth = 2;
  ctx.beginPath();
  ctx.arc(0, 0, r * 0.82, 0.35, 1.35);
  ctx.stroke();

  orbSpriteCache.set(key, canvas);
  return canvas;
}

export function renderArena(
  ctx: CanvasRenderingContext2D,
  engine: OrbitalEngine,
  theme: ThemeSpec,
  width: number,
  height: number,
  options: RenderOptions = {}
): ArenaTransform {
  const transform = computeArenaTransform(width, height);
  const { cx, cy } = transform;
  const scale = engine.phase === 'title' ? transform.scale * 0.78 : transform.scale;
  const t = engine.elapsed;
  const colorblindMode = Boolean(options.colorblindMode);
  const reducedMotion = Boolean(options.reducedMotion);

  // 1. Blit cached full-viewport celestial backdrop (ultra fast!)
  const bgCanvas = getBackdropCanvas(width, height, theme);
  ctx.drawImage(bgCanvas, 0, 0, width, height);

  // Subtle twinkle on 18 accent stars (static when reducedMotion is enabled)
  ctx.fillStyle = theme.starTint;
  for (let i = 0; i < 18; i++) {
    const star = BG_STARS[i];
    const alpha = reducedMotion
      ? 0.42
      : 0.25 + 0.55 * (0.5 + 0.5 * Math.sin(t * star.speed * 1.4 + star.phase));
    ctx.globalAlpha = alpha;
    ctx.fillRect(star.nx * width - 1, star.ny * height - 1, star.r * 1.4, star.r * 1.4);
  }
  ctx.globalAlpha = 1;

  // Apply decaying camera trauma shake inside arena space (disabled under reducedMotion)
  const shakeMag = reducedMotion ? 0 : engine.trauma * engine.trauma * 9.5;
  const shakeX = shakeMag > 0.05 ? Math.sin(t * 71.3) * shakeMag : 0;
  const shakeY = shakeMag > 0.05 ? Math.cos(t * 59.7) * shakeMag : 0;

  ctx.save();
  ctx.translate(cx + shakeX, cy + shakeY);
  ctx.scale(scale, scale);

  // 2. Astrolabe Polar Grid & Orbit Guides
  drawAstrolabeBackdrop(ctx, engine, theme);

  // 3. Event Horizon Danger Ring & Breach Countdown Arc
  drawEventHorizonRing(ctx, engine, theme);

  // 4. Incoming Orb Trajectory Guides & Magnetic Snap Previews
  drawIncomingGuides(ctx, engine);
  drawSnapPreviews(ctx, engine);

  // 4b. Diegetic Touch Spin Arc / Thumb Torque Indicator
  if (engine.phase === 'playing' && options.touchFeedback?.active) {
    drawTouchFeedback(ctx, options.touchFeedback, theme);
  }

  // 5. Center Alchemist Magnetic Core + Repel Pulse Charge Ring
  drawAlchemistCore(ctx, engine, theme);

  // 6. Shockwave Rings
  for (let i = 0; i < engine.shockwaves.length; i++) {
    const sw = engine.shockwaves[i];
    const alpha = Math.max(0, sw.life / sw.maxLife);
    ctx.save();
    ctx.strokeStyle = sw.color;
    ctx.globalAlpha = alpha * 0.85;
    ctx.lineWidth = sw.lineWidth * (0.6 + alpha * 0.6);
    ctx.beginPath();
    ctx.arc(sw.x, sw.y, Math.max(1, sw.radius), 0, Math.PI * 2);
    ctx.stroke();
    ctx.restore();
  }

  // 7. Orbs (incoming first, docked on top)
  const frozen = engine.freezeRemaining > 0;
  for (let i = 0; i < engine.orbs.length; i++) {
    const orb = engine.orbs[i];
    if (orb.state === 'incoming') {
      drawCrystalOrb(ctx, orb, t, frozen, colorblindMode);
    }
  }
  for (let i = 0; i < engine.orbs.length; i++) {
    const orb = engine.orbs[i];
    if (orb.state === 'docked') {
      drawCrystalOrb(ctx, orb, t, false, colorblindMode);
    }
  }

  // 8. Electric Fusion Arcs
  for (let i = 0; i < engine.arcs.length; i++) {
    drawElectricArc(ctx, engine.arcs[i]);
  }

  // 9. Pooled Particles
  for (let i = 0; i < engine.particles.length; i++) {
    const pt = engine.particles[i];
    if (!pt.active) continue;
    const alpha = Math.max(0, pt.life / pt.maxLife);
    ctx.globalAlpha = alpha;
    ctx.fillStyle = pt.color;
    if (pt.kind === 'shard') {
      ctx.save();
      ctx.translate(pt.x, pt.y);
      ctx.rotate(Math.atan2(pt.vy, pt.vx));
      ctx.beginPath();
      ctx.moveTo(pt.size * 1.4, 0);
      ctx.lineTo(0, pt.size * 0.65);
      ctx.lineTo(-pt.size * 1.1, 0);
      ctx.lineTo(0, -pt.size * 0.65);
      ctx.closePath();
      ctx.fill();
      ctx.restore();
    } else {
      ctx.beginPath();
      ctx.arc(pt.x, pt.y, pt.size * (0.4 + alpha * 0.6), 0, Math.PI * 2);
      ctx.fill();
    }
  }
  ctx.globalAlpha = 1;

  // 10. Cryo Field Freeze Ring Overlay (adapts to Single Circle or Twin Stadium boundary)
  if (frozen) {
    const freezeRatio = Math.min(1, engine.freezeRemaining / Math.max(1, engine.cryoDuration));
    const [cA, cB] = engine.getCorePositions();
    const boundaryR = engine.getDangerRadius() + 8;
    const perimeter = getStadiumPerimeter(cA.x, cA.y, cB.x, cB.y, boundaryR);
    ctx.save();
    ctx.strokeStyle = 'rgba(130, 236, 255, 0.85)';
    ctx.lineWidth = 3.5;
    ctx.lineCap = 'round';
    if (engine.twinSplit > 0.02) {
      ctx.setLineDash([perimeter * freezeRatio, perimeter]);
      traceStadiumPath(ctx, cA.x, cA.y, cB.x, cB.y, boundaryR);
      ctx.stroke();
      ctx.setLineDash([]);
    } else {
      ctx.beginPath();
      ctx.arc(0, 0, boundaryR, -Math.PI / 2, -Math.PI / 2 + Math.PI * 2 * freezeRatio);
      ctx.stroke();
    }
    ctx.restore();
  }

  // 11. Floating Score & Chain Popups
  for (let i = 0; i < engine.popups.length; i++) {
    const p = engine.popups[i];
    const ratio = Math.max(0, p.life / p.maxLife);
    const popScale = p.scale * (0.88 + Math.sin(Math.min(1, (1 - ratio) * 4) * Math.PI * 0.5) * 0.18);
    ctx.save();
    ctx.translate(p.x, p.y);
    ctx.scale(popScale, popScale);
    ctx.globalAlpha = Math.min(1, ratio * 1.6);
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';

    ctx.font = '800 15px "Avenir Next", "Segoe UI", system-ui, sans-serif';
    ctx.lineWidth = 4;
    ctx.strokeStyle = 'rgba(5, 8, 18, 0.85)';
    ctx.strokeText(p.text, 0, 0);
    ctx.fillStyle = p.color;
    ctx.fillText(p.text, 0, 0);

    if (p.subtext) {
      ctx.font = '700 9.5px "Avenir Next", "Segoe UI", system-ui, sans-serif';
      ctx.lineWidth = 3;
      ctx.strokeText(p.subtext, 0, 14);
      ctx.fillStyle = '#ffffff';
      ctx.fillText(p.subtext, 0, 14);
    }
    ctx.restore();
  }

  ctx.restore();

  if (engine.transmuteFlash > 0 && !reducedMotion) {
    ctx.fillStyle = `rgba(255, 240, 195, ${engine.transmuteFlash * 0.14})`;
    ctx.fillRect(0, 0, width, height);
  }

  return transform;
}

function drawTouchFeedback(
  ctx: CanvasRenderingContext2D,
  touch: TouchFeedbackState,
  theme: ThemeSpec
): void {
  if (touch.mode !== 'rotate') return;
  const dist = Math.hypot(touch.wx, touch.wy);
  if (dist < CORE_RADIUS * 1.1) return;

  const angle = Math.atan2(touch.wy, touch.wx);
  const clampedR = Math.min(SPAWN_RADIUS - 8, Math.max(CORE_RADIUS + 26, dist));
  const arcSpan = 0.42;

  ctx.save();
  ctx.strokeStyle = theme.accent;
  ctx.globalAlpha = 0.42;
  ctx.lineWidth = 3;
  ctx.lineCap = 'round';
  ctx.beginPath();
  ctx.arc(0, 0, clampedR, angle - arcSpan, angle + arcSpan);
  ctx.stroke();

  // Thumb contact dot
  ctx.fillStyle = '#ffffff';
  ctx.globalAlpha = 0.65;
  ctx.beginPath();
  ctx.arc(Math.cos(angle) * clampedR, Math.sin(angle) * clampedR, 4, 0, Math.PI * 2);
  ctx.fill();

  // Subtle directional arrowhead on the spin leading edge
  if (Math.abs(touch.spinDir) > 0.05) {
    const dir = touch.spinDir > 0 ? 1 : -1;
    const tipAngle = angle + dir * arcSpan;
    const tx = Math.cos(tipAngle) * clampedR;
    const ty = Math.sin(tipAngle) * clampedR;
    const tangent = tipAngle + dir * (Math.PI / 2);
    ctx.save();
    ctx.translate(tx, ty);
    ctx.rotate(tangent);
    ctx.fillStyle = theme.accent;
    ctx.globalAlpha = 0.72;
    ctx.beginPath();
    ctx.moveTo(6, 0);
    ctx.lineTo(-4, 4);
    ctx.lineTo(-4, -4);
    ctx.closePath();
    ctx.fill();
    ctx.restore();
  }
  ctx.restore();
}

function getStadiumPerimeter(ax: number, ay: number, bx: number, by: number, r: number): number {
  const segLen = Math.hypot(bx - ax, by - ay);
  return 2 * Math.PI * r + 2 * segLen;
}

function traceStadiumPath(
  ctx: CanvasRenderingContext2D,
  ax: number,
  ay: number,
  bx: number,
  by: number,
  r: number
): void {
  const dx = bx - ax;
  const dy = by - ay;
  const segLen = Math.hypot(dx, dy);
  if (segLen < 0.5) {
    ctx.beginPath();
    ctx.arc((ax + bx) * 0.5, (ay + by) * 0.5, r, 0, Math.PI * 2);
    return;
  }
  const axisAngle = Math.atan2(dy, dx);
  ctx.beginPath();
  // Cap around Core B (positive axis side)
  ctx.arc(bx, by, r, axisAngle - Math.PI / 2, axisAngle + Math.PI / 2);
  // Cap around Core A (negative axis side)
  ctx.arc(ax, ay, r, axisAngle + Math.PI / 2, axisAngle + (Math.PI * 3) / 2);
  ctx.closePath();
}

function drawAstrolabeBackdrop(
  ctx: CanvasRenderingContext2D,
  engine: OrbitalEngine,
  theme: ThemeSpec
): void {
  const split = engine.twinSplit;
  const [cA, cB] = engine.getCorePositions();
  const coreR = engine.getCoreRadius();
  const dangerR = engine.getDangerRadius();

  ctx.save();
  ctx.strokeStyle = theme.gridColor;
  ctx.lineWidth = 1;

  if (split <= 0.04) {
    const rings = [64, 98, 168];
    for (const r of rings) {
      ctx.beginPath();
      ctx.arc(0, 0, r, 0, Math.PI * 2);
      ctx.stroke();
    }

    ctx.save();
    ctx.rotate(engine.clusterAngle);
    for (let i = 0; i < 12; i++) {
      const a = (i / 12) * Math.PI * 2;
      ctx.beginPath();
      ctx.moveTo(Math.cos(a) * (CORE_RADIUS + 14), Math.sin(a) * (CORE_RADIUS + 14));
      ctx.lineTo(Math.cos(a) * (DANGER_RADIUS - 4), Math.sin(a) * (DANGER_RADIUS - 4));
      ctx.stroke();
    }

    ctx.strokeStyle = theme.ringColor;
    ctx.lineWidth = 1.4;
    for (let i = 0; i < 24; i++) {
      const a = (i / 24) * Math.PI * 2;
      const len = i % 3 === 0 ? 7 : 3.5;
      ctx.beginPath();
      ctx.moveTo(Math.cos(a) * (DANGER_RADIUS - len - 5), Math.sin(a) * (DANGER_RADIUS - len - 5));
      ctx.lineTo(Math.cos(a) * (DANGER_RADIUS - 5), Math.sin(a) * (DANGER_RADIUS - 5));
      ctx.stroke();
    }
    ctx.restore();
  } else {
    // Dual counter-rotating astrolabe reticles + figure-8 harmonic field contours
    const cores = [
      { pos: cA, angle: engine.clusterAngle, tint: 'rgba(56, 189, 248, 0.22)' },
      { pos: cB, angle: engine.clusterAngleB, tint: 'rgba(251, 191, 36, 0.22)' },
    ];
    for (const c of cores) {
      ctx.save();
      ctx.translate(c.pos.x, c.pos.y);
      ctx.strokeStyle = c.tint;
      ctx.lineWidth = 1.1;
      for (const r of [coreR + 22, coreR + 54, dangerR - 14]) {
        ctx.beginPath();
        ctx.arc(0, 0, r, 0, Math.PI * 2);
        ctx.stroke();
      }
      ctx.rotate(c.angle);
      ctx.strokeStyle = theme.gridColor;
      for (let i = 0; i < 8; i++) {
        const a = (i / 8) * Math.PI * 2;
        ctx.beginPath();
        ctx.moveTo(Math.cos(a) * (coreR + 10), Math.sin(a) * (coreR + 10));
        ctx.lineTo(Math.cos(a) * (dangerR - 12), Math.sin(a) * (dangerR - 12));
        ctx.stroke();
      }
      ctx.restore();
    }

    // Outer stadium orbital guide
    ctx.strokeStyle = 'rgba(251, 191, 36, 0.14)';
    ctx.lineWidth = 1;
    traceStadiumPath(ctx, cA.x, cA.y, cB.x, cB.y, dangerR + 24);
    ctx.stroke();
  }
  ctx.restore();
}

function drawEventHorizonRing(
  ctx: CanvasRenderingContext2D,
  engine: OrbitalEngine,
  theme: ThemeSpec
): void {
  const dangerRatio = Math.min(1, engine.dangerTimer / DANGER_GRACE_SECONDS);
  const isBinarySurge = engine.phase === 'playing' && (engine.isBinarySurgeWave() || engine.twinSplit > 0.04);
  const pulse = 0.5 + 0.5 * Math.sin(engine.elapsed * (dangerRatio > 0 ? 14 : isBinarySurge ? 6 : 2.6));
  const [cA, cB] = engine.getCorePositions();
  const dangerR = engine.getDangerRadius();
  const isStadium = engine.twinSplit > 0.02;

  ctx.save();

  if (dangerRatio > 0) {
    ctx.strokeStyle = theme.dangerColor;
    ctx.globalAlpha = 0.25 + pulse * 0.35;
    ctx.lineWidth = 8;
    traceStadiumPath(ctx, cA.x, cA.y, cB.x, cB.y, dangerR);
    ctx.stroke();
  } else if (isBinarySurge) {
    // Golden-amber + cyan anomaly resonance halo during Twin Core boss waves
    ctx.strokeStyle = '#f59e0b';
    ctx.globalAlpha = 0.18 + pulse * 0.2;
    ctx.lineWidth = 6.5;
    traceStadiumPath(ctx, cA.x, cA.y, cB.x, cB.y, dangerR);
    ctx.stroke();
  } else if (engine.feverRemaining > 0) {
    ctx.strokeStyle = '#fde047';
    ctx.globalAlpha = 0.22 + pulse * 0.22;
    ctx.lineWidth = 7;
    ctx.beginPath();
    ctx.arc(0, 0, DANGER_RADIUS, 0, Math.PI * 2);
    ctx.stroke();
  }

  // Dashed Event Horizon perimeter (smoothly morphs from Circle to Stadium / Figure-8 envelope)
  ctx.save();
  if (!isStadium) {
    ctx.rotate(-engine.elapsed * (isBinarySurge ? 0.45 : 0.14));
  } else {
    ctx.lineDashOffset = -engine.elapsed * 26;
  }
  ctx.setLineDash([10, 7]);
  ctx.lineWidth = dangerRatio > 0 ? 2.6 : isBinarySurge ? 2.4 : 1.8;
  ctx.strokeStyle =
    dangerRatio > 0
      ? theme.dangerColor
      : isBinarySurge
        ? '#fbbf24'
        : engine.feverRemaining > 0
          ? '#fde047'
          : theme.ringColor;
  ctx.globalAlpha = dangerRatio > 0 ? 0.76 + pulse * 0.24 : isBinarySurge ? 0.9 : 0.78;
  traceStadiumPath(ctx, cA.x, cA.y, cB.x, cB.y, dangerR);
  ctx.stroke();
  ctx.restore();

  // Subtle pinched figure-8 inner field contour when split into Twin Cores
  if (isStadium) {
    const pinchAlpha = Math.min(1, engine.twinSplit) * (0.24 + pulse * 0.16);
    ctx.save();
    ctx.strokeStyle = '#38bdf8';
    ctx.globalAlpha = pinchAlpha;
    ctx.lineWidth = 1.4;
    ctx.setLineDash([5, 6]);
    ctx.beginPath();
    ctx.arc(cA.x, cA.y, dangerR - 10, 0, Math.PI * 2);
    ctx.stroke();
    ctx.strokeStyle = '#fbbf24';
    ctx.beginPath();
    ctx.arc(cB.x, cB.y, dangerR - 10, 0, Math.PI * 2);
    ctx.stroke();
    ctx.setLineDash([]);
    ctx.restore();
  }

  // Red breach countdown progress along the Event Horizon perimeter
  if (dangerRatio > 0.01) {
    ctx.strokeStyle = '#ff3855';
    ctx.lineWidth = 4;
    ctx.lineCap = 'round';
    if (isStadium) {
      const perim = getStadiumPerimeter(cA.x, cA.y, cB.x, cB.y, dangerR + 3);
      ctx.setLineDash([perim * dangerRatio, perim]);
      traceStadiumPath(ctx, cA.x, cA.y, cB.x, cB.y, dangerR + 3);
      ctx.stroke();
      ctx.setLineDash([]);
    } else {
      ctx.beginPath();
      ctx.arc(0, 0, DANGER_RADIUS + 3, -Math.PI / 2, -Math.PI / 2 + Math.PI * 2 * dangerRatio);
      ctx.stroke();
    }
  }

  ctx.restore();
}

function drawIncomingGuides(ctx: CanvasRenderingContext2D, engine: OrbitalEngine): void {
  const [cA, cB] = engine.getCorePositions();
  const coreR = engine.getCoreRadius();
  const dangerR = engine.getDangerRadius();

  ctx.save();
  for (let i = 0; i < engine.orbs.length; i++) {
    const orb = engine.orbs[i];
    if (orb.state !== 'incoming') continue;

    const nearestIdx = engine.getNearestCoreIndex(orb.x, orb.y);
    const targetCore = nearestIdx === 0 ? cA : cB;
    const rx = orb.x - targetCore.x;
    const ry = orb.y - targetCore.y;
    const dist = Math.hypot(rx, ry) || 1;
    const nx = rx / dist;
    const ny = ry / dist;

    const guideColor =
      orb.special === 'prism'
        ? '#f0abfc'
        : orb.special === 'obsidian'
          ? '#a8a29e'
          : ORB_VISUALS[orb.element].arcColor;
    const arrowColor =
      orb.special === 'prism'
        ? '#f0abfc'
        : orb.special === 'obsidian'
          ? '#d97706'
          : ORB_VISUALS[orb.element].core;

    ctx.strokeStyle = guideColor;
    ctx.globalAlpha = 0.28;
    ctx.lineWidth = 1.3;
    ctx.setLineDash([4, 5]);
    ctx.beginPath();
    ctx.moveTo(orb.x, orb.y);
    ctx.lineTo(targetCore.x + nx * (coreR + 16), targetCore.y + ny * (coreR + 16));
    ctx.stroke();
    ctx.setLineDash([]);

    const segDist = distPointToSegment(orb.x, orb.y, cA.x, cA.y, cB.x, cB.y);
    if (segDist > dangerR - 4) {
      const rxArrow = targetCore.x + nx * Math.min(dist - 10, dangerR + 1);
      const ryArrow = targetCore.y + ny * Math.min(dist - 10, dangerR + 1);
      const angle = Math.atan2(-ny, -nx);
      ctx.save();
      ctx.translate(rxArrow, ryArrow);
      ctx.rotate(angle);
      ctx.globalAlpha = 0.9;
      ctx.fillStyle = arrowColor;
      ctx.beginPath();
      ctx.moveTo(6.5, 0);
      ctx.lineTo(-4, 4.5);
      ctx.lineTo(-2, 0);
      ctx.lineTo(-4, -4.5);
      ctx.closePath();
      ctx.fill();
      ctx.restore();
    }
  }
  ctx.restore();
}

function drawSnapPreviews(ctx: CanvasRenderingContext2D, engine: OrbitalEngine): void {
  const previews = engine.getSnapPreviews();
  if (previews.length === 0) return;

  const orbById = new Map<number, Orb>();
  for (let i = 0; i < engine.orbs.length; i++) {
    orbById.set(engine.orbs[i].id, engine.orbs[i]);
  }

  const pulse = 0.5 + 0.5 * Math.sin(engine.elapsed * 10);

  ctx.save();
  for (const preview of previews) {
    const incoming = orbById.get(preview.incomingId);
    const target = orbById.get(preview.targetOrbId);
    if (!incoming || !target) continue;

    const highlightColor = preview.willForgeSupernova ? '#fde047' : preview.color;

    // Glowing magnetic snap tether from incoming orb to landing point
    ctx.strokeStyle = highlightColor;
    ctx.globalAlpha = preview.willMerge ? 0.65 + pulse * 0.25 : 0.35;
    ctx.lineWidth = preview.willMerge ? 2.8 : 1.6;
    ctx.beginPath();
    ctx.moveTo(incoming.x, incoming.y);
    ctx.lineTo(preview.landingX, preview.landingY);
    ctx.stroke();

    if (preview.willMerge) {
      ctx.strokeStyle = '#ffffff';
      ctx.globalAlpha = 0.55 + pulse * 0.3;
      ctx.lineWidth = 1.1;
      ctx.stroke();
    }

    // Ghost landing pocket ring
    ctx.strokeStyle = highlightColor;
    ctx.globalAlpha = preview.willMerge ? 0.72 + pulse * 0.22 : 0.4;
    ctx.lineWidth = preview.willMerge ? 2.0 : 1.3;
    ctx.setLineDash([4, 3]);
    ctx.beginPath();
    ctx.arc(preview.landingX, preview.landingY, incoming.radius * 0.92, 0, Math.PI * 2);
    ctx.stroke();
    ctx.setLineDash([]);

    // Highlight every connected docked orb that will fuse with this landing
    for (const id of preview.matchedOrbIds) {
      const mOrb = orbById.get(id);
      if (!mOrb) continue;
      ctx.strokeStyle = highlightColor;
      ctx.globalAlpha = preview.willMerge ? 0.65 + pulse * 0.3 : 0.35;
      ctx.lineWidth = preview.willMerge ? 2.6 : 1.6;
      ctx.beginPath();
      ctx.arc(
        mOrb.x,
        mOrb.y,
        mOrb.radius + (preview.willMerge ? 3.5 + pulse * 1.5 : 2.5),
        0,
        Math.PI * 2
      );
      ctx.stroke();
    }
  }
  ctx.restore();
}

function drawPlasmaTether(
  ctx: CanvasRenderingContext2D,
  engine: OrbitalEngine,
  ax: number,
  ay: number,
  bx: number,
  by: number
): void {
  const dx = bx - ax;
  const dy = by - ay;
  const len = Math.hypot(dx, dy);
  if (len < 4) return;

  const t = engine.elapsed;
  const nx = -dy / len;
  const ny = dx / len;
  const boost = 1 + engine.bridgeFlashTimer * 1.4;
  const alpha = Math.min(1, engine.twinSplit * 1.35);

  ctx.save();
  ctx.globalAlpha = alpha;

  // Wide soft plasma sheath gradient connecting Core A and Core B
  const sheath = ctx.createLinearGradient(ax, ay, bx, by);
  sheath.addColorStop(0, 'rgba(56, 189, 248, 0.42)');
  sheath.addColorStop(0.5, 'rgba(253, 224, 71, 0.55)');
  sheath.addColorStop(1, 'rgba(251, 146, 60, 0.42)');
  ctx.strokeStyle = sheath;
  ctx.lineWidth = 11 * boost;
  ctx.lineCap = 'round';
  ctx.beginPath();
  ctx.moveTo(ax, ay);
  ctx.lineTo(bx, by);
  ctx.stroke();

  // Dual animated plasma filaments oscillating across the tether
  const filaments = [
    { color: '#38bdf8', amp: 5.5 * boost, freq: 3, speed: 9, phase: 0, width: 2.2 },
    { color: '#fde047', amp: 4.5 * boost, freq: 4, speed: -11, phase: 1.8, width: 1.8 },
  ];
  const steps = 18;
  for (const fil of filaments) {
    ctx.strokeStyle = fil.color;
    ctx.lineWidth = fil.width;
    ctx.beginPath();
    for (let i = 0; i <= steps; i++) {
      const f = i / steps;
      const envelope = Math.sin(f * Math.PI);
      const wave = Math.sin(f * Math.PI * fil.freq + t * fil.speed + fil.phase) * fil.amp * envelope;
      const px = ax + dx * f + nx * wave;
      const py = ay + dy * f + ny * wave;
      if (i === 0) ctx.moveTo(px, py);
      else ctx.lineTo(px, py);
    }
    ctx.stroke();
  }

  // Hot white plasma core line
  ctx.strokeStyle = 'rgba(255, 255, 255, 0.85)';
  ctx.lineWidth = 1.4 * boost;
  ctx.beginPath();
  ctx.moveTo(ax, ay);
  ctx.lineTo(bx, by);
  ctx.stroke();

  // Central Binary Bridge resonance node
  const mx = (ax + bx) * 0.5;
  const my = (ay + by) * 0.5;
  const nodeR = (7.5 + Math.sin(t * 7) * 1.5) * (1 + engine.bridgeFlashTimer * 0.6);
  ctx.fillStyle = 'rgba(253, 224, 71, 0.25)';
  ctx.beginPath();
  ctx.arc(mx, my, nodeR * 1.9, 0, Math.PI * 2);
  ctx.fill();

  ctx.fillStyle = '#fffbeb';
  ctx.strokeStyle = '#fbbf24';
  ctx.lineWidth = 1.6;
  ctx.beginPath();
  ctx.arc(mx, my, nodeR * 0.65, 0, Math.PI * 2);
  ctx.fill();
  ctx.stroke();

  ctx.restore();
}

function drawSingleCore(
  ctx: CanvasRenderingContext2D,
  x: number,
  y: number,
  r: number,
  rotAngle: number,
  spinSign: number,
  theme: ThemeSpec,
  repelActive: boolean,
  repelCharge: number,
  feverActive: boolean,
  twinPolarity: 'single' | 'alpha' | 'beta',
  t: number
): void {
  ctx.save();
  ctx.translate(x, y);

  // Outer aura ring
  ctx.fillStyle = repelActive
    ? 'rgba(104, 224, 255, 0.24)'
    : feverActive
      ? 'rgba(253, 224, 71, 0.26)'
      : twinPolarity === 'alpha'
        ? 'rgba(56, 189, 248, 0.24)'
        : twinPolarity === 'beta'
          ? 'rgba(251, 146, 60, 0.24)'
          : theme.accentSoft;
  ctx.beginPath();
  ctx.arc(0, 0, r * (repelActive ? 1.85 : feverActive ? 1.66 : 1.48), 0, Math.PI * 2);
  ctx.fill();

  const coreGrad = ctx.createRadialGradient(-r * 0.25, -r * 0.25, r * 0.1, 0, 0, r);
  if (repelActive) {
    coreGrad.addColorStop(0, '#ffffff');
    coreGrad.addColorStop(0.45, '#7ceeff');
    coreGrad.addColorStop(1, '#10588c');
  } else if (twinPolarity === 'alpha') {
    coreGrad.addColorStop(0, '#f0f9ff');
    coreGrad.addColorStop(0.48, '#38bdf8');
    coreGrad.addColorStop(1, '#0c4a6e');
  } else if (twinPolarity === 'beta') {
    coreGrad.addColorStop(0, '#fffbeb');
    coreGrad.addColorStop(0.48, '#f59e0b');
    coreGrad.addColorStop(1, '#7c2d12');
  } else {
    coreGrad.addColorStop(0, theme.coreInner);
    coreGrad.addColorStop(0.5, theme.coreMid);
    coreGrad.addColorStop(1, theme.coreOuter);
  }
  ctx.fillStyle = coreGrad;
  ctx.beginPath();
  ctx.arc(0, 0, r, 0, Math.PI * 2);
  ctx.fill();

  ctx.strokeStyle = repelActive
    ? '#c9f8ff'
    : feverActive
      ? '#fde047'
      : twinPolarity === 'alpha'
        ? '#7dd3fc'
        : twinPolarity === 'beta'
          ? '#fcd34d'
          : theme.accent;
  ctx.lineWidth = 2.2;
  ctx.stroke();

  // Counter-rotating Alchemist Hexagram Sigil
  ctx.save();
  ctx.rotate(rotAngle * 0.75 + t * spinSign * (repelActive ? -2.8 : 0.55));
  ctx.strokeStyle = 'rgba(255, 255, 255, 0.65)';
  ctx.lineWidth = 1.3;
  const sigilR = r * 0.62;
  for (let tri = 0; tri < 2; tri++) {
    ctx.beginPath();
    for (let v = 0; v < 3; v++) {
      const a = (v / 3) * Math.PI * 2 + (tri * Math.PI) / 3;
      const px = Math.cos(a) * sigilR;
      const py = Math.sin(a) * sigilR;
      if (v === 0) ctx.moveTo(px, py);
      else ctx.lineTo(px, py);
    }
    ctx.closePath();
    ctx.stroke();
  }
  ctx.restore();

  ctx.fillStyle = '#ffffff';
  ctx.beginPath();
  ctx.arc(0, 0, Math.max(3.2, r * 0.14), 0, Math.PI * 2);
  ctx.fill();

  // Diegetic Repel Pulse Charge Ring framing the core
  const chargeR = r + 4.5;
  ctx.strokeStyle = 'rgba(255, 255, 255, 0.16)';
  ctx.lineWidth = 2.3;
  ctx.beginPath();
  ctx.arc(0, 0, chargeR, 0, Math.PI * 2);
  ctx.stroke();

  if (repelCharge > 0.01) {
    ctx.strokeStyle = repelActive
      ? '#9ef5ff'
      : twinPolarity === 'alpha'
        ? '#38bdf8'
        : twinPolarity === 'beta'
          ? '#fbbf24'
          : feverActive
            ? '#fde047'
            : theme.accent;
    ctx.lineWidth = 2.6;
    ctx.lineCap = 'round';
    ctx.beginPath();
    ctx.arc(0, 0, chargeR, -Math.PI / 2, -Math.PI / 2 + Math.PI * 2 * repelCharge);
    ctx.stroke();
  }

  ctx.restore();
}

function drawAlchemistCore(
  ctx: CanvasRenderingContext2D,
  engine: OrbitalEngine,
  theme: ThemeSpec
): void {
  const t = engine.elapsed;
  const breath = Math.sin(t * 3.1) * 1.2 + engine.corePulse * 4.5;
  const baseR = engine.getCoreRadius() + breath * 0.4;
  const feverActive = engine.feverRemaining > 0;

  if (engine.twinSplit <= 0.04) {
    drawSingleCore(
      ctx,
      0,
      0,
      baseR,
      engine.clusterAngle,
      1,
      theme,
      engine.repelActive,
      engine.repelCharge,
      feverActive,
      'single',
      t
    );
    return;
  }

  const [cA, cB] = engine.getCorePositions();
  drawPlasmaTether(ctx, engine, cA.x, cA.y, cB.x, cB.y);

  // Core A (Left-Upper, clockwise)
  drawSingleCore(
    ctx,
    cA.x,
    cA.y,
    baseR,
    engine.clusterAngle,
    1,
    theme,
    engine.repelActive,
    engine.repelCharge,
    feverActive,
    'alpha',
    t
  );

  // Core B (Right-Lower, counter-clockwise)
  drawSingleCore(
    ctx,
    cB.x,
    cB.y,
    baseR,
    engine.clusterAngleB,
    -1,
    theme,
    engine.repelActive,
    engine.repelCharge,
    feverActive,
    'beta',
    t
  );
}

function drawCrystalOrb(
  ctx: CanvasRenderingContext2D,
  orb: Orb,
  time: number,
  isFrozen: boolean,
  colorblindMode = false
): void {
  const scaleBounce = 1 + orb.pulse * 0.16;
  const r = orb.radius * scaleBounce;

  ctx.save();
  ctx.translate(orb.x, orb.y);

  // Rotating Supernova Star corona spikes behind sprite
  if (orb.isSupernova) {
    ctx.save();
    ctx.rotate(time * 2.2);
    const spikes = 8;
    const outerR = r * (1.42 + Math.sin(time * 8) * 0.1);
    const innerR = r * 0.72;
    ctx.beginPath();
    for (let i = 0; i < spikes * 2; i++) {
      const rad = i % 2 === 0 ? outerR : innerR;
      const a = (i / (spikes * 2)) * Math.PI * 2;
      if (i === 0) ctx.moveTo(Math.cos(a) * rad, Math.sin(a) * rad);
      else ctx.lineTo(Math.cos(a) * rad, Math.sin(a) * rad);
    }
    ctx.closePath();
    ctx.fillStyle = 'rgba(255, 240, 175, 0.88)';
    ctx.fill();
    ctx.restore();
  }

  // Rotating iridescent halo ring for Prismatic Wild Orbs
  if (orb.special === 'prism') {
    ctx.save();
    ctx.rotate(-time * 2.4);
    ctx.strokeStyle = 'rgba(240, 171, 252, 0.85)';
    ctx.lineWidth = 1.8;
    ctx.setLineDash([5, 4]);
    ctx.beginPath();
    ctx.arc(0, 0, r + 3.2, 0, Math.PI * 2);
    ctx.stroke();
    ctx.restore();
  }

  // Fast single-blit of pre-rendered high-DPI 3D crystal sphere sprite
  const sprite = getOrbSprite(orb.element, orb.isSupernova, orb.special, colorblindMode);
  const drawHalf = r * ORB_SPRITE_DRAW_RATIO;
  ctx.drawImage(sprite, -drawHalf, -drawHalf, drawHalf * 2, drawHalf * 2);

  if (orb.flash > 0.02) {
    ctx.fillStyle = `rgba(255, 255, 255, ${orb.flash * 0.65})`;
    ctx.beginPath();
    ctx.arc(0, 0, r, 0, Math.PI * 2);
    ctx.fill();
  }

  if (isFrozen) {
    ctx.strokeStyle = 'rgba(185, 246, 255, 0.9)';
    ctx.lineWidth = 1.6;
    ctx.beginPath();
    ctx.arc(0, 0, r + 1, 0, Math.PI * 2);
    ctx.stroke();
  }

  ctx.restore();
}

function drawElementGlyph(
  ctx: CanvasRenderingContext2D,
  element: OrbElement,
  s: number,
  highContrast = false
): void {
  ctx.save();
  ctx.strokeStyle = highContrast ? '#ffffff' : 'rgba(255, 255, 255, 0.76)';
  ctx.fillStyle = highContrast ? 'rgba(255, 255, 255, 0.36)' : 'rgba(255, 255, 255, 0.24)';
  ctx.lineWidth = highContrast ? 3.8 : 2.6;
  ctx.lineJoin = 'round';
  ctx.lineCap = 'round';

  ctx.beginPath();
  if (element === 'ruby') {
    ctx.moveTo(0, -s);
    ctx.lineTo(s * 0.88, s * 0.72);
    ctx.lineTo(-s * 0.88, s * 0.72);
    ctx.closePath();
    ctx.fill();
    ctx.stroke();
  } else if (element === 'sapphire') {
    ctx.moveTo(0, -s * 1.05);
    ctx.lineTo(s * 0.82, 0);
    ctx.lineTo(0, s * 1.05);
    ctx.lineTo(-s * 0.82, 0);
    ctx.closePath();
    ctx.fill();
    ctx.stroke();
  } else if (element === 'emerald') {
    for (let i = 0; i < 6; i++) {
      const a = (i / 6) * Math.PI * 2 - Math.PI / 6;
      const px = Math.cos(a) * s * 0.92;
      const py = Math.sin(a) * s * 0.92;
      if (i === 0) ctx.moveTo(px, py);
      else ctx.lineTo(px, py);
    }
    ctx.closePath();
    ctx.fill();
    ctx.stroke();
  } else if (element === 'topaz') {
    ctx.moveTo(s * 0.2, -s);
    ctx.lineTo(-s * 0.45, s * 0.05);
    ctx.lineTo(s * 0.12, s * 0.05);
    ctx.lineTo(-s * 0.2, s);
    ctx.stroke();
  } else {
    ctx.arc(0, 0, s * 0.84, 0.55, Math.PI * 2 - 0.55);
    ctx.quadraticCurveTo(-s * 0.1, 0, Math.cos(0.55) * s * 0.84, Math.sin(0.55) * s * 0.84);
    ctx.fill();
    ctx.stroke();
  }
  ctx.restore();
}

function drawSupernovaGlyph(ctx: CanvasRenderingContext2D, s: number): void {
  ctx.save();
  ctx.fillStyle = '#ffffff';
  ctx.beginPath();
  for (let i = 0; i < 8; i++) {
    const r = i % 2 === 0 ? s : s * 0.38;
    const a = (i / 8) * Math.PI * 2 - Math.PI / 2;
    if (i === 0) ctx.moveTo(Math.cos(a) * r, Math.sin(a) * r);
    else ctx.lineTo(Math.cos(a) * r, Math.sin(a) * r);
  }
  ctx.closePath();
  ctx.fill();
  ctx.restore();
}

function drawElectricArc(
  ctx: CanvasRenderingContext2D,
  arc: { x1: number; y1: number; x2: number; y2: number; color: string; life: number; maxLife: number; seed: number }
): void {
  const alpha = Math.max(0, arc.life / arc.maxLife);
  const segments = 6;
  const dx = arc.x2 - arc.x1;
  const dy = arc.y2 - arc.y1;
  const len = Math.hypot(dx, dy) || 1;
  const px = -dy / len;
  const py = dx / len;

  ctx.save();
  ctx.strokeStyle = arc.color;
  ctx.globalAlpha = alpha;
  ctx.lineWidth = 3.2 * alpha + 1;
  ctx.lineCap = 'round';
  ctx.lineJoin = 'round';

  ctx.beginPath();
  ctx.moveTo(arc.x1, arc.y1);
  for (let i = 1; i < segments; i++) {
    const frac = i / segments;
    const jitter = Math.sin(arc.seed + i * 19.7 + arc.life * 45) * Math.min(14, len * 0.16);
    ctx.lineTo(arc.x1 + dx * frac + px * jitter, arc.y1 + dy * frac + py * jitter);
  }
  ctx.lineTo(arc.x2, arc.y2);
  ctx.stroke();

  ctx.strokeStyle = '#ffffff';
  ctx.lineWidth = 1.2 * alpha;
  ctx.stroke();
  ctx.restore();
}
