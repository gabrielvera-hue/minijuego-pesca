import type { FishSpecies } from './dailySeed.ts';

/**
 * Draws authentic Golfo San Matías targets strictly top-down along the fishing ring:
 * - Salmón de mar (silver-turquoise marine salmon with rosy shimmer)
 * - Langostino patagónico (vibrant coral-orange segmented prawn with flowing antennae & tail fan)
 */
export function drawTargetFish(
  ctx: CanvasRenderingContext2D,
  x: number,
  y: number,
  tangentAngleRad: number,
  species: FishSpecies,
  sizeScale: number,
  lifeRatio: number, // 1 = fresh spawn, 0 = about to expire
  entryProgress: number, // 0..1 spawn pop animation
  timeSec: number,
): void {
  const popScale =
    entryProgress < 1
      ? 0.25 + Math.sin(entryProgress * Math.PI * 0.72) * 0.9
      : 1;
  const exitAlpha = lifeRatio < 0.16 ? Math.max(0, lifeRatio / 0.16) : 1;

  ctx.save();
  ctx.translate(x, y);
  ctx.globalAlpha = exitAlpha;

  // 1. Expanding ripple ring on spawn
  if (entryProgress < 1) {
    const r = 18 + entryProgress * 34;
    ctx.strokeStyle = `rgba(224, 249, 255, ${(1 - entryProgress) * 0.75})`;
    ctx.lineWidth = 2.5 * (1 - entryProgress * 0.5);
    ctx.beginPath();
    ctx.arc(0, 0, r, 0, Math.PI * 2);
    ctx.stroke();
  }

  // 2. Target reticle + shrinking remaining lifetime ring
  const reticleR = 27 * sizeScale;
  ctx.fillStyle = 'rgba(6, 33, 44, 0.44)';
  ctx.beginPath();
  ctx.arc(0, 0, reticleR, 0, Math.PI * 2);
  ctx.fill();

  ctx.strokeStyle = 'rgba(255, 255, 255, 0.28)';
  ctx.lineWidth = 2.5;
  ctx.beginPath();
  ctx.arc(0, 0, reticleR, 0, Math.PI * 2);
  ctx.stroke();

  const arcColor =
    lifeRatio > 0.48
      ? '#67e8f9'
      : lifeRatio > 0.24
        ? '#facc15'
        : '#f87171';
  ctx.strokeStyle = arcColor;
  ctx.lineWidth = 3.5;
  ctx.lineCap = 'round';
  ctx.beginPath();
  ctx.arc(0, 0, reticleR, -Math.PI / 2, -Math.PI / 2 + Math.PI * 2 * Math.max(0, lifeRatio));
  ctx.stroke();

  // 3. Draw target species top-down
  ctx.rotate(tangentAngleRad);
  const s = sizeScale * popScale * 1.12;
  ctx.scale(s, s);

  if (species === 'langostino') {
    drawLangostino(ctx, timeSec);
  } else {
    drawSalmonDeMar(ctx, timeSec);
  }

  ctx.restore();
}

function drawSalmonDeMar(ctx: CanvasRenderingContext2D, timeSec: number): void {
  const tailSwing = Math.sin(timeSec * 13) * 4.8;

  // Soft underwater drop shadow
  ctx.save();
  ctx.translate(4, 6);
  ctx.fillStyle = 'rgba(2, 20, 30, 0.45)';
  ctx.beginPath();
  ctx.ellipse(0, 0, 16, 7.2, 0, 0, Math.PI * 2);
  ctx.fill();
  ctx.restore();

  // Luminous target aura
  ctx.save();
  ctx.shadowColor = 'rgba(186, 230, 253, 0.9)';
  ctx.shadowBlur = 11;

  // Forked translucent tail fin
  ctx.fillStyle = '#93c5fd';
  ctx.beginPath();
  ctx.moveTo(-12, 0);
  ctx.quadraticCurveTo(-19, -4 + tailSwing * 0.45, -24, -8 + tailSwing);
  ctx.lineTo(-19, tailSwing * 0.3);
  ctx.lineTo(-24, 8 + tailSwing);
  ctx.quadraticCurveTo(-19, 4 + tailSwing * 0.45, -12, 0);
  ctx.closePath();
  ctx.fill();

  // Graceful silver pectoral fins
  ctx.fillStyle = 'rgba(224, 242, 254, 0.88)';
  ctx.beginPath();
  ctx.ellipse(2.5, -8.5, 6, 2.7, -0.58, 0, Math.PI * 2);
  ctx.ellipse(2.5, 8.5, 6, 2.7, 0.58, 0, Math.PI * 2);
  ctx.fill();

  // Iridescent marine salmon body (deep sea blue-slate back -> silvery-pearl flank -> rosy nose)
  const grad = ctx.createLinearGradient(17, -7, -14, 7);
  grad.addColorStop(0, '#f8fafc');
  grad.addColorStop(0.28, '#38bdf8');
  grad.addColorStop(0.62, '#0284c7');
  grad.addColorStop(1, '#1e3a8a');
  ctx.fillStyle = grad;
  ctx.beginPath();
  ctx.moveTo(17, 0);
  ctx.bezierCurveTo(10, -8.2, -6, -8.2, -14, 0);
  ctx.bezierCurveTo(-6, 8.2, 10, 8.2, 17, 0);
  ctx.closePath();
  ctx.fill();

  // Crisp luminous contour
  ctx.strokeStyle = 'rgba(255, 255, 255, 0.94)';
  ctx.lineWidth = 1.6;
  ctx.stroke();
  ctx.restore();

  // Delicate pink-silver salmon flank glint
  ctx.strokeStyle = 'rgba(254, 205, 211, 0.78)';
  ctx.lineWidth = 2;
  ctx.lineCap = 'round';
  ctx.beginPath();
  ctx.moveTo(10, 0);
  ctx.lineTo(-9, tailSwing * 0.08);
  ctx.stroke();

  // Subtle dorsal dark spots
  ctx.fillStyle = 'rgba(15, 23, 42, 0.55)';
  ctx.beginPath();
  ctx.arc(2, -2.5, 1.1, 0, Math.PI * 2);
  ctx.arc(-4, -2, 1.0, 0, Math.PI * 2);
  ctx.arc(-2, 2.2, 1.0, 0, Math.PI * 2);
  ctx.fill();

  // Eyes peeking on sides
  ctx.fillStyle = '#0f172a';
  ctx.beginPath();
  ctx.arc(11.5, -3.5, 1.6, 0, Math.PI * 2);
  ctx.arc(11.5, 3.5, 1.6, 0, Math.PI * 2);
  ctx.fill();
  ctx.fillStyle = '#ffffff';
  ctx.beginPath();
  ctx.arc(12, -3.9, 0.6, 0, Math.PI * 2);
  ctx.arc(12, 3.1, 0.6, 0, Math.PI * 2);
  ctx.fill();
}

function drawLangostino(ctx: CanvasRenderingContext2D, timeSec: number): void {
  const wiggle = Math.sin(timeSec * 16) * 2.4;

  // Soft underwater drop shadow
  ctx.save();
  ctx.translate(4, 5);
  ctx.fillStyle = 'rgba(2, 20, 30, 0.44)';
  ctx.beginPath();
  ctx.ellipse(0, 0, 15, 6.5, 0, 0, Math.PI * 2);
  ctx.fill();
  ctx.restore();

  ctx.save();
  ctx.shadowColor = 'rgba(253, 186, 116, 0.92)';
  ctx.shadowBlur = 11;

  // Sweeping delicate curved antennae streaming along the sides
  ctx.strokeStyle = 'rgba(254, 215, 170, 0.9)';
  ctx.lineWidth = 1.2;
  ctx.beginPath();
  ctx.moveTo(13, -2);
  ctx.quadraticCurveTo(22, -10, 8, -14 + wiggle * 0.4);
  ctx.moveTo(13, 2);
  ctx.quadraticCurveTo(22, 10, 8, 14 - wiggle * 0.4);
  ctx.stroke();

  // Tiny fanned tail uropods
  ctx.fillStyle = '#fb7185';
  ctx.strokeStyle = 'rgba(255, 247, 237, 0.9)';
  ctx.lineWidth = 1.1;
  for (const ang of [-0.52, 0, 0.52]) {
    ctx.save();
    ctx.translate(-12, wiggle * 0.25);
    ctx.rotate(ang);
    ctx.beginPath();
    ctx.ellipse(-5, 0, 5.5, 2.2, 0, 0, Math.PI * 2);
    ctx.fill();
    ctx.stroke();
    ctx.restore();
  }

  // Segmented Patagonian shrimp carapace + tail plates (vibrant coral-orange-pink!)
  const bodyGrad = ctx.createLinearGradient(14, -6, -13, 6);
  bodyGrad.addColorStop(0, '#fed7aa');
  bodyGrad.addColorStop(0.25, '#fb923c');
  bodyGrad.addColorStop(0.65, '#f97316');
  bodyGrad.addColorStop(1, '#fb7185');
  ctx.fillStyle = bodyGrad;
  ctx.strokeStyle = 'rgba(255, 255, 255, 0.92)';
  ctx.lineWidth = 1.5;

  ctx.beginPath();
  ctx.moveTo(15, 0);
  ctx.bezierCurveTo(10, -7.2, -3, -6.4, -13, wiggle * 0.25);
  ctx.bezierCurveTo(-3, 6.4, 10, 7.2, 15, 0);
  ctx.closePath();
  ctx.fill();
  ctx.stroke();
  ctx.restore();

  // Distinctive shrimp shell segment bands
  ctx.strokeStyle = 'rgba(255, 237, 213, 0.85)';
  ctx.lineWidth = 1.3;
  for (const sx of [5, 0, -4.5, -8.5]) {
    const h = sx === 5 ? 5.6 : sx === 0 ? 5.2 : sx === -4.5 ? 4.2 : 2.8;
    ctx.beginPath();
    ctx.moveTo(sx, -h);
    ctx.quadraticCurveTo(sx - 2, 0, sx, h);
    ctx.stroke();
  }

  // Glossy coral highlight along center spine
  ctx.strokeStyle = 'rgba(255, 255, 255, 0.7)';
  ctx.lineWidth = 1.6;
  ctx.lineCap = 'round';
  ctx.beginPath();
  ctx.moveTo(11, -1.2);
  ctx.lineTo(-4, -0.8);
  ctx.stroke();

  // Tiny dark stalked shrimp eyes
  ctx.fillStyle = '#0f172a';
  ctx.beginPath();
  ctx.arc(13.2, -3.4, 1.5, 0, Math.PI * 2);
  ctx.arc(13.2, 3.4, 1.5, 0, Math.PI * 2);
  ctx.fill();
}
