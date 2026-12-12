import { ORB_VISUALS } from './themes';
import { HudSnapshot, OrbElement, ThemeSpec } from './types';

/**
 * Generates a high-resolution 720x1080 portrait PNG High-Score Card
 * rendered completely procedurally on an offscreen HTML5 Canvas.
 */
export function generateHighScoreCardDataUrl(
  snapshot: HudSnapshot,
  theme: ThemeSpec
): string {
  const width = 720;
  const height = 1080;
  const canvas = document.createElement('canvas');
  canvas.width = width;
  canvas.height = height;
  const ctx = canvas.getContext('2d');
  if (!ctx) return '';

  // 1. Rich theme background gradient
  const bg = ctx.createRadialGradient(width * 0.5, height * 0.36, 40, width * 0.5, height * 0.5, 760);
  bg.addColorStop(0, theme.bgInner);
  bg.addColorStop(0.55, theme.bgAccent);
  bg.addColorStop(1, theme.bgOuter);
  ctx.fillStyle = bg;
  ctx.fillRect(0, 0, width, height);

  // Subtle decorative starfield
  ctx.fillStyle = theme.starTint;
  for (let i = 0; i < 70; i++) {
    const sx = ((Math.sin(i * 19.31) * 43758.5) % 1 + 1) % 1;
    const sy = ((Math.sin(i * 47.17) * 24634.6) % 1 + 1) % 1;
    ctx.globalAlpha = 0.18 + (i % 4) * 0.1;
    ctx.beginPath();
    ctx.arc(sx * width, sy * height, 1.2 + (i % 3) * 0.8, 0, Math.PI * 2);
    ctx.fill();
  }
  ctx.globalAlpha = 1;

  // Outer celestial hairline border frame
  ctx.strokeStyle = theme.surfaceBorder;
  ctx.lineWidth = 2;
  ctx.strokeRect(32, 32, width - 64, height - 64);

  // 2. Title Header
  ctx.textAlign = 'center';
  ctx.fillStyle = theme.accent;
  ctx.font = '700 20px "Avenir Next", "Segoe UI", system-ui, sans-serif';
  ctx.fillText('ORBITAL ALCHEMY', width / 2, 98);

  ctx.fillStyle = '#f8fafc';
  ctx.font = '800 40px "Avenir Next", "Segoe UI", system-ui, sans-serif';
  ctx.fillText('GRAVITY MERGE', width / 2, 148);

  // 3. Centerpiece Astrolabe Core Emblem + Orbiting Orbs
  const cx = width / 2;
  const cy = 365;

  ctx.save();
  ctx.strokeStyle = theme.ringColor;
  ctx.lineWidth = 2;
  ctx.setLineDash([12, 9]);
  ctx.beginPath();
  ctx.arc(cx, cy, 148, 0, Math.PI * 2);
  ctx.stroke();
  ctx.setLineDash([]);

  ctx.strokeStyle = theme.gridColor;
  ctx.beginPath();
  ctx.arc(cx, cy, 108, 0, Math.PI * 2);
  ctx.stroke();

  // Glowing Alchemist Core
  const coreGrad = ctx.createRadialGradient(cx - 14, cy - 14, 8, cx, cy, 56);
  coreGrad.addColorStop(0, theme.coreInner);
  coreGrad.addColorStop(0.5, theme.coreMid);
  coreGrad.addColorStop(1, theme.coreOuter);
  ctx.fillStyle = coreGrad;
  ctx.beginPath();
  ctx.arc(cx, cy, 56, 0, Math.PI * 2);
  ctx.fill();
  ctx.strokeStyle = theme.accent;
  ctx.lineWidth = 3;
  ctx.stroke();

  // Orbiting Crystal Orbs around emblem
  const elements: OrbElement[] = ['ruby', 'sapphire', 'emerald', 'topaz', 'amethyst'];
  for (let i = 0; i < 5; i++) {
    const a = (i / 5) * Math.PI * 2 - Math.PI / 2;
    const ox = cx + Math.cos(a) * 108;
    const oy = cy + Math.sin(a) * 108;
    const vis = ORB_VISUALS[elements[i]];
    const oGrad = ctx.createRadialGradient(ox - 8, oy - 8, 3, ox, oy, 24);
    oGrad.addColorStop(0, vis.highlight);
    oGrad.addColorStop(0.35, vis.core);
    oGrad.addColorStop(0.8, vis.mid);
    oGrad.addColorStop(1, vis.rim);
    ctx.fillStyle = oGrad;
    ctx.beginPath();
    ctx.arc(ox, oy, 24, 0, Math.PI * 2);
    ctx.fill();
  }
  ctx.restore();

  // 4. Primary Score Block
  ctx.fillStyle = 'rgba(226, 232, 240, 0.72)';
  ctx.font = '600 18px "Avenir Next", "Segoe UI", system-ui, sans-serif';
  ctx.fillText(snapshot.isNewBest ? 'NEW ALL-TIME BEST' : 'FINAL SCORE', width / 2, 578);

  ctx.fillStyle = '#ffffff';
  ctx.font = '800 84px ui-monospace, "SFMono-Regular", monospace';
  ctx.fillText(snapshot.score.toLocaleString(), width / 2, 662);

  // Divider line
  ctx.strokeStyle = theme.surfaceBorder;
  ctx.lineWidth = 1.5;
  ctx.beginPath();
  ctx.moveTo(96, 706);
  ctx.lineTo(width - 96, 706);
  ctx.stroke();

  // 5. Stat Row (All-Time Best, Wave Reached, Max Chain)
  const stats = [
    { label: 'ALL-TIME BEST', value: snapshot.bestScore.toLocaleString() },
    { label: 'WAVE REACHED', value: `${snapshot.wave}` },
    { label: 'MAX CHAIN', value: `x${snapshot.maxChain}` },
  ];

  stats.forEach((item, idx) => {
    const sx = 148 + idx * 212;
    ctx.fillStyle = 'rgba(203, 213, 225, 0.72)';
    ctx.font = '600 15px "Avenir Next", "Segoe UI", system-ui, sans-serif';
    ctx.fillText(item.label, sx, 766);

    ctx.fillStyle = idx === 0 ? '#facc15' : '#f8fafc';
    ctx.font = '800 34px ui-monospace, "SFMono-Regular", monospace';
    ctx.fillText(item.value, sx, 814);
  });

  // Secondary stat line
  ctx.fillStyle = 'rgba(203, 213, 225, 0.75)';
  ctx.font = '500 18px "Avenir Next", "Segoe UI", system-ui, sans-serif';
  ctx.fillText(
    `${snapshot.totalMerges} Merges  ·  ${snapshot.supernovasTriggered} Supernovas  ·  ${theme.name}`,
    width / 2,
    894
  );

  // Footer stamp
  ctx.fillStyle = theme.accent;
  ctx.font = '600 17px "Avenir Next", "Segoe UI", system-ui, sans-serif';
  ctx.fillText('Can you survive the Event Horizon?', width / 2, 976);

  ctx.fillStyle = 'rgba(148, 163, 184, 0.65)';
  ctx.font = '500 14px "Avenir Next", "Segoe UI", system-ui, sans-serif';
  ctx.fillText('ORBITAL ALCHEMY: GRAVITY MERGE', width / 2, 1012);

  return canvas.toDataURL('image/png');
}

export async function downloadOrShareScoreCard(
  snapshot: HudSnapshot,
  theme: ThemeSpec
): Promise<{ dataUrl: string; method: 'shared' | 'downloaded' }> {
  const dataUrl = generateHighScoreCardDataUrl(snapshot, theme);
  if (!dataUrl) return { dataUrl: '', method: 'downloaded' };

  // Try Web Share API with file on supported mobile browsers first
  if (typeof navigator !== 'undefined' && typeof navigator.share === 'function' && typeof File !== 'undefined') {
    try {
      const res = await fetch(dataUrl);
      const blob = await res.blob();
      const file = new File([blob], `orbital-alchemy-${snapshot.score}.png`, { type: 'image/png' });
      if (navigator.canShare && navigator.canShare({ files: [file] })) {
        await navigator.share({
          title: 'Orbital Alchemy: Gravity Merge',
          text: `I scored ${snapshot.score.toLocaleString()} reaching Wave ${snapshot.wave} in Orbital Alchemy!`,
          files: [file],
        });
        return { dataUrl, method: 'shared' };
      }
    } catch {
      // User canceled or Web Share unavailable; fall back to clean download
    }
  }

  const link = document.createElement('a');
  link.href = dataUrl;
  link.download = `orbital-alchemy-score-${snapshot.score}.png`;
  document.body.appendChild(link);
  link.click();
  document.body.removeChild(link);
  return { dataUrl, method: 'downloaded' };
}
