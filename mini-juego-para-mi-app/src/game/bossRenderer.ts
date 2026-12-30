import type { BossType } from './constants.ts';

/**
 * Renders the 3 Golfo San Matías bosses using the user's high-resolution RGBA
 * artwork composited realistically half-in / half-out of the animated ocean:
 * - Offscreen waterline alpha masking (no hard horizontal cut, no pasted-on look)
 * - Submerged lower-body turquoise refraction tint + shifting caustic shimmer
 * - Foreground translucent water veil, organic foam collar & flying droplets
 * - Dramatic vertical breach emergence & buoyant wave bobbing
 */

export interface BossDrawParams {
  type: BossType;
  cx: number;
  cy: number;
  radius: number;
  timeSec: number;
  entryProgress: number; // 0..1 emerge animation
  hitFlash: number; // 0..1 impact glow pulse
  hitsDone: number;
  requiredHits: number;
  scaleOverride?: number;
  alphaOverride?: number;
  disableRipples?: boolean;
}

interface BossAssetSpec {
  url: string;
  // Exact trimmed bounding box of non-transparent pixels inside the PNG
  sx: number;
  sy: number;
  sw: number;
  sh: number;
  // Waterline fraction from top of cropped bbox (0 = top, 1 = bottom).
  // Above waterline = dry/emerged; below = refracted & submerged under water veil.
  waterlineFrac: number;
  // Soft transition thickness around waterline (fraction of height)
  blendFrac: number;
  // Vertical placement bias relative to fishing ring center
  yOffsetFrac: number;
  // Draw scale relative to ring diameter
  widthScale: number;
  // Whether this boss is viewed strictly overhead (whale) vs angled emerging (fish/sea lion)
  overhead: boolean;
}

const BOSS_ASSETS: Record<BossType, BossAssetSpec> = {
  giant_fish: {
    url: '/assets/aistudio/Pez_saltando_entre_salpicaduras_0c017ce5.png',
    sx: 16,
    sy: 10,
    sw: 1280,
    sh: 1176,
    waterlineFrac: 0.72,
    blendFrac: 0.24,
    yOffsetFrac: -0.02,
    widthScale: 0.88,
    overhead: false,
  },
  sea_lion: {
    url: '/assets/aistudio/Le_n_marino_con_gafas_de_sol_______1__23fb3c0f.png',
    sx: 58,
    sy: 8,
    sw: 1446,
    sh: 1008,
    waterlineFrac: 0.62,
    blendFrac: 0.24,
    yOffsetFrac: 0.01,
    widthScale: 0.96,
    overhead: false,
  },
  buff_shrimp: {
    url: '/assets/aistudio/Gamba_musculosa_surgiendo_del_agua_4c4292a6.png',
    sx: 26,
    sy: 4,
    sw: 1168,
    sh: 1292,
    waterlineFrac: 0.72,
    blendFrac: 0.24,
    yOffsetFrac: -0.02,
    widthScale: 0.78,
    overhead: false,
  },
  manta_ray: {
    url: '/assets/aistudio/Raya_voladora_entre_salpicaduras_33ad6efd.png',
    sx: 12,
    sy: 84,
    sw: 1518,
    sh: 906,
    waterlineFrac: 0.68,
    blendFrac: 0.25,
    yOffsetFrac: 0.0,
    widthScale: 1.02,
    overhead: false,
  },
  shark: {
    url: '/assets/aistudio/Tibur_n_saltando_entre_salpicaduras_033d1771.png',
    sx: 46,
    sy: 76,
    sw: 1440,
    sh: 928,
    waterlineFrac: 0.7,
    blendFrac: 0.25,
    yOffsetFrac: -0.01,
    widthScale: 1.04,
    overhead: false,
  },
};

interface LoadedBossAsset {
  img: HTMLImageElement;
  loaded: boolean;
  // Pre-rendered turquoise-tinted underwater silhouette/lower-body canvas
  underwaterCanvas: HTMLCanvasElement | null;
}

const assetCache: Partial<Record<BossType, LoadedBossAsset>> = {};
let compositeCanvas: HTMLCanvasElement | null = null;
let compositeCtx: CanvasRenderingContext2D | null = null;

function getCompositeBuffer(size: number): {
  canvas: HTMLCanvasElement;
  ctx: CanvasRenderingContext2D;
} | null {
  if (typeof document === 'undefined') return null;
  if (!compositeCanvas) {
    compositeCanvas = document.createElement('canvas');
    compositeCtx = compositeCanvas.getContext('2d');
  }
  const target = Math.max(256, Math.min(512, Math.ceil(size)));
  if (compositeCanvas.width !== target || compositeCanvas.height !== target) {
    compositeCanvas.width = target;
    compositeCanvas.height = target;
  }
  if (!compositeCtx) return null;
  compositeCtx.clearRect(0, 0, target, target);
  return { canvas: compositeCanvas, ctx: compositeCtx };
}

function buildUnderwaterTintCanvas(
  img: HTMLImageElement,
  spec: BossAssetSpec,
): HTMLCanvasElement | null {
  if (typeof document === 'undefined') return null;
  const maxDim = 340;
  const aspect = spec.sw / spec.sh;
  const cw = aspect >= 1 ? maxDim : Math.round(maxDim * aspect);
  const ch = aspect >= 1 ? Math.round(maxDim / aspect) : maxDim;

  const c = document.createElement('canvas');
  c.width = cw;
  c.height = ch;
  const g = c.getContext('2d');
  if (!g) return null;

  // Draw base cropped creature
  g.drawImage(img, spec.sx, spec.sy, spec.sw, spec.sh, 0, 0, cw, ch);

  // Shift hue/color deeply into Golfo San Matías petrol-turquoise so submerged half looks underwater
  g.globalCompositeOperation = 'source-atop';
  const tintGrad = g.createLinearGradient(0, 0, 0, ch);
  tintGrad.addColorStop(0, 'rgba(6, 78, 99, 0.34)');
  tintGrad.addColorStop(0.5, 'rgba(4, 54, 72, 0.62)');
  tintGrad.addColorStop(1, 'rgba(2, 34, 48, 0.86)');
  g.fillStyle = tintGrad;
  g.fillRect(0, 0, cw, ch);
  g.globalCompositeOperation = 'source-over';

  return c;
}

export function preloadBossImages(): void {
  if (typeof Image === 'undefined') return;
  (Object.keys(BOSS_ASSETS) as BossType[]).forEach((type) => {
    if (assetCache[type]) return;
    const spec = BOSS_ASSETS[type];
    const entry: LoadedBossAsset = {
      img: new Image(),
      loaded: false,
      underwaterCanvas: null,
    };
    entry.img.decoding = 'async';
    entry.img.onload = () => {
      entry.loaded = true;
      entry.underwaterCanvas = buildUnderwaterTintCanvas(entry.img, spec);
    };
    entry.img.src = spec.url;
    assetCache[type] = entry;
  });
}

// Kick off eager loading in browser contexts
if (typeof window !== 'undefined') {
  preloadBossImages();
}

export function drawBossCreature(ctx: CanvasRenderingContext2D, p: BossDrawParams): void {
  const { type, cx, cy, radius, timeSec, entryProgress, hitFlash } = p;
  preloadBossImages();

  const spec = BOSS_ASSETS[type];
  const entry = Math.max(0, Math.min(1, entryProgress));

  // Dramatic breach upward emergence with heavy buoyant overshoot settle
  let emergeLift = 0;
  let emergeScale = 1;
  if (entry < 1) {
    // 0..0.62 rises powerfully from deep water; 0.62..1 settles back onto waterline
    if (entry < 0.62) {
      const k = entry / 0.62;
      const easeOut = 1 - (1 - k) ** 3;
      emergeLift = (1 - easeOut) * (radius * 0.58) - Math.sin(k * Math.PI) * radius * 0.08;
      emergeScale = 0.72 + easeOut * 0.34;
    } else {
      const k = (entry - 0.62) / 0.38;
      const settle = Math.sin(k * Math.PI) * (1 - k) * radius * 0.08;
      emergeLift = -settle;
      emergeScale = 1.06 - k * 0.06;
    }
  }

  const isHeavy = type === 'buff_shrimp' || type === 'manta_ray' || type === 'shark';

  // Gentle organic ocean wave bob & breathing sway
  const bobY =
    Math.sin(timeSec * (type === 'buff_shrimp' ? 2.4 : type === 'shark' ? 3.1 : type === 'manta_ray' ? 2.2 : type === 'sea_lion' ? 2.6 : 3.2)) *
    (isHeavy ? 4.8 : 4.2);
  const swayRad =
    Math.sin(timeSec * (type === 'manta_ray' ? 1.6 : type === 'shark' ? 2.3 : 1.9)) *
    (type === 'manta_ray' ? 0.055 : isHeavy ? 0.048 : 0.04);

  const shakeX = hitFlash > 0 ? Math.sin(timeSec * 85) * 6 * hitFlash : 0;
  const shakeY = hitFlash > 0 ? Math.cos(timeSec * 72) * 4 * hitFlash : 0;

  const scale = (p.scaleOverride ?? 1) * emergeScale;
  const alpha = p.alphaOverride ?? Math.max(0.15, Math.min(1, entry * 3.2));

  const ringDiam = radius * 2;
  const drawW = ringDiam * spec.widthScale;
  const drawH = drawW * (spec.sh / spec.sw);

  ctx.save();
  ctx.translate(cx + shakeX, cy + shakeY);
  ctx.globalAlpha = Math.max(0, Math.min(1, alpha));

  // 1. Expanding concentric surface ripples around emerging animal
  if (!p.disableRipples) {
    const rippleCount = isHeavy ? 4 : 3;
    for (let i = 0; i < rippleCount; i++) {
      const rt = (timeSec * (isHeavy ? 0.62 : 0.68) + i / rippleCount) % 1;
      const rippleR = radius * (0.45 + rt * 0.56) * (isHeavy ? 1.04 : 0.94);
      const rippleColor =
        type === 'shark'
          ? `rgba(254, 226, 226, ${(1 - rt) * 0.48})`
          : type === 'buff_shrimp'
            ? `rgba(255, 237, 213, ${(1 - rt) * 0.52})`
            : `rgba(218, 250, 255, ${(1 - rt) * 0.52})`;
      ctx.strokeStyle = rippleColor;
      ctx.lineWidth = (isHeavy ? 3.8 : 2.8) * (1 - rt * 0.55);
      ctx.beginPath();
      ctx.ellipse(0, radius * 0.08, rippleR, rippleR * 0.72, 0, 0, Math.PI * 2);
      ctx.stroke();
    }
  }

  ctx.scale(scale, scale);

  // 2. Deep underwater abyssal shadow & displaced dark wake
  const shadowR = Math.max(drawW, drawH) * 0.58;
  const shadowY = drawH * 0.14;
  const shadowGrad = ctx.createRadialGradient(0, shadowY, radius * 0.1, 0, shadowY, shadowR);
  shadowGrad.addColorStop(0, isHeavy ? 'rgba(1, 14, 24, 0.72)' : 'rgba(2, 20, 32, 0.58)');
  shadowGrad.addColorStop(0.58, 'rgba(3, 30, 44, 0.28)');
  shadowGrad.addColorStop(1, 'rgba(3, 30, 44, 0)');
  ctx.fillStyle = shadowGrad;
  ctx.beginPath();
  ctx.ellipse(0, shadowY, shadowR * 0.92, shadowR * 0.68, 0, 0, Math.PI * 2);
  ctx.fill();

  const cached = assetCache[type];
  const centerY = radius * spec.yOffsetFrac;
  const waterlineY = centerY + (spec.waterlineFrac - 0.5) * drawH;

  if (cached?.loaded) {
    // 3. Submerged refracted lower body (below the waterline, tinted turquoise + shimmering wave warp)
    const underwater = cached.underwaterCanvas;
    if (underwater) {
      ctx.save();
      ctx.translate(0, centerY + bobY * 0.55 + emergeLift * 0.7);
      ctx.rotate(swayRad * 0.65);
      // Clip to submerged region around/below the waterline so it sits beneath water surface
      const subWave = Math.sin(timeSec * 3.1) * 3.2;
      ctx.beginPath();
      if (spec.overhead) {
        ctx.arc(0, 0, Math.max(drawW, drawH) * 0.62, 0, Math.PI * 2);
      } else {
        ctx.rect(-drawW * 0.7, (spec.waterlineFrac - 0.64) * drawH + subWave, drawW * 1.4, drawH * 0.95);
      }
      ctx.clip();
      ctx.globalAlpha *= 0.86;
      // Subtle horizontal refraction shift makes submerged half look optically beneath water
      const refractShiftX = Math.sin(timeSec * 2.8) * 2.2;
      ctx.drawImage(
        underwater,
        -drawW * 0.5 + refractShiftX,
        -drawH * 0.5 + 3,
        drawW,
        drawH,
      );
      ctx.restore();
    }

    // 4. Emerged upper body composited with smooth feathered curved waterline mask (half in / half out!)
    const bufSize = Math.ceil(Math.max(drawW, drawH) * 1.18);
    const buf = getCompositeBuffer(bufSize);
    if (buf) {
      const { canvas: bc, ctx: bctx } = buf;
      const bs = bc.width;
      const fitScale = bs / (Math.max(drawW, drawH) * 1.18);
      const bw = drawW * fitScale;
      const bh = drawH * fitScale;
      const bx = (bs - bw) * 0.5;
      const by = (bs - bh) * 0.5 + (bobY + emergeLift) * fitScale;

      bctx.save();
      bctx.translate(bs * 0.5, bs * 0.5);
      bctx.rotate(swayRad);
      bctx.translate(-bs * 0.5, -bs * 0.5);

      bctx.drawImage(cached.img, spec.sx, spec.sy, spec.sw, spec.sh, bx, by, bw, bh);

      // Subtle cool sunlit marine rim integration (source-atop keeps alpha exact!)
      bctx.globalCompositeOperation = 'source-atop';
      if (hitFlash > 0.04) {
        bctx.fillStyle = `rgba(254, 249, 195, ${hitFlash * 0.52})`;
        bctx.fillRect(0, 0, bs, bs);
      }
      // Subtle wet lower sheen blending animal into ocean color at base
      const waterGrade = bctx.createLinearGradient(0, by + bh * (spec.waterlineFrac - 0.16), 0, by + bh);
      waterGrade.addColorStop(0, 'rgba(12, 92, 114, 0)');
      waterGrade.addColorStop(0.55, 'rgba(14, 116, 144, 0.24)');
      waterGrade.addColorStop(1, 'rgba(4, 58, 76, 0.62)');
      bctx.fillStyle = waterGrade;
      bctx.fillRect(0, 0, bs, bs);

      // Soft curved alpha mask so the creature emerges smoothly from the ocean surface!
      bctx.globalCompositeOperation = 'destination-in';
      if (spec.overhead) {
        // Whale viewed from above: massive head/rostrum dry & crisp in upper-center,
        // flanks & lower body softly submerging underwater along an organic oval!
        const rGrad = bctx.createRadialGradient(
          bs * 0.5,
          bs * 0.36 + emergeLift * 0.45 * fitScale,
          bs * 0.16,
          bs * 0.5,
          bs * 0.48,
          bs * 0.46,
        );
        rGrad.addColorStop(0, 'rgba(255,255,255,1)');
        rGrad.addColorStop(0.62, 'rgba(255,255,255,0.92)');
        rGrad.addColorStop(0.84, 'rgba(255,255,255,0.38)');
        rGrad.addColorStop(1, 'rgba(255,255,255,0)');
        bctx.fillStyle = rGrad;
        bctx.fillRect(0, 0, bs, bs);
      } else {
        // Fish & Sea Lion emerging upward: sharp upper body, feathered wavy waterline cut
        const maskTop = by + bh * (spec.waterlineFrac - spec.blendFrac * 0.5);
        const maskBot = by + bh * Math.min(1, spec.waterlineFrac + spec.blendFrac * 0.9);
        const wGrad = bctx.createLinearGradient(0, maskTop, 0, maskBot);
        wGrad.addColorStop(0, 'rgba(255,255,255,1)');
        wGrad.addColorStop(0.45, 'rgba(255,255,255,0.82)');
        wGrad.addColorStop(0.8, 'rgba(255,255,255,0.22)');
        wGrad.addColorStop(1, 'rgba(255,255,255,0)');
        bctx.fillStyle = wGrad;
        bctx.fillRect(0, 0, bs, bs);
      }

      // Hard outer soft fade inside the fishing ring (prevents clipping straight edges)
      if (entry < 0.95) {
        const emergeMask = bctx.createRadialGradient(bs * 0.5, bs * 0.44, bs * 0.15, bs * 0.5, bs * 0.5, bs * 0.52);
        emergeMask.addColorStop(0, 'rgba(255,255,255,1)');
        emergeMask.addColorStop(0.78, 'rgba(255,255,255,0.95)');
        emergeMask.addColorStop(1, 'rgba(255,255,255,0)');
        bctx.fillStyle = emergeMask;
        bctx.fillRect(0, 0, bs, bs);
      }

      bctx.restore();

      const drawBufSize = bs / fitScale;
      ctx.drawImage(
        bc,
        -drawBufSize * 0.5,
        centerY - drawBufSize * 0.5,
        drawBufSize,
        drawBufSize,
      );
    }

    // 5. Shimmering translucent turquoise water veil + caustic streaks across submerged half
    drawSubmergedWaterVeil(ctx, type, drawW, drawH, centerY, waterlineY, timeSec, spec.overhead);

    // 6. Organic white foam collar, breaching splash arcs & flying water droplets
    drawWaterlineFoamAndSplash(ctx, type, drawW, drawH, centerY, waterlineY, timeSec, entry, spec.overhead);

    // 7. Extra dramatic aura ring for final-tier bosses
    if (type === 'buff_shrimp' || type === 'manta_ray' || type === 'shark') {
      const auraColor =
        type === 'buff_shrimp'
          ? 'rgba(251, 146, 60, 0.26)'
          : type === 'manta_ray'
            ? 'rgba(56, 189, 248, 0.26)'
            : 'rgba(248, 113, 113, 0.28)';
      const pulse = 0.78 + Math.sin(timeSec * 5.2) * 0.22;
      const ag = ctx.createRadialGradient(0, centerY, radius * 0.18, 0, centerY, radius * 0.85);
      ag.addColorStop(0, auraColor);
      ag.addColorStop(1, 'rgba(0,0,0,0)');
      ctx.save();
      ctx.globalAlpha = pulse;
      ctx.fillStyle = ag;
      ctx.beginPath();
      ctx.arc(0, centerY, radius * 0.85, 0, Math.PI * 2);
      ctx.fill();
      ctx.restore();
    }
  } else {
    // Graceful brief splash ring while PNG warms up (milliseconds)
    const pulseGrad = ctx.createRadialGradient(0, 0, 8, 0, 0, radius * 0.48);
    pulseGrad.addColorStop(0, 'rgba(224, 242, 254, 0.72)');
    pulseGrad.addColorStop(0.6, 'rgba(14, 116, 144, 0.35)');
    pulseGrad.addColorStop(1, 'rgba(14, 116, 144, 0)');
    ctx.fillStyle = pulseGrad;
    ctx.beginPath();
    ctx.arc(0, 0, radius * 0.48, 0, Math.PI * 2);
    ctx.fill();
  }

  // Mobile-safe additive impact glow burst over boss when hit
  if (hitFlash > 0.05) {
    const flashGrad = ctx.createRadialGradient(0, 0, 8, 0, 0, radius * 0.86);
    flashGrad.addColorStop(0, `rgba(255, 255, 255, ${hitFlash * 0.55})`);
    flashGrad.addColorStop(0.55, `rgba(253, 224, 71, ${hitFlash * 0.3})`);
    flashGrad.addColorStop(1, 'rgba(253, 224, 71, 0)');
    ctx.fillStyle = flashGrad;
    ctx.beginPath();
    ctx.arc(0, 0, radius * 0.86, 0, Math.PI * 2);
    ctx.fill();
  }

  ctx.restore();
}

function drawSubmergedWaterVeil(
  ctx: CanvasRenderingContext2D,
  type: BossType,
  drawW: number,
  drawH: number,
  centerY: number,
  waterlineY: number,
  t: number,
  overhead: boolean,
): void {
  ctx.save();
  if (overhead) {
    // Gentle translucent caustic wave ribbons washing across the whale's submerged flippers & flanks
    const veilGrad = ctx.createRadialGradient(0, centerY - drawH * 0.08, drawW * 0.14, 0, centerY + drawH * 0.08, drawW * 0.54);
    veilGrad.addColorStop(0, 'rgba(14, 116, 144, 0)');
    veilGrad.addColorStop(0.55, 'rgba(10, 96, 118, 0.24)');
    veilGrad.addColorStop(1, 'rgba(8, 72, 92, 0.04)');
    ctx.fillStyle = veilGrad;
    ctx.beginPath();
    ctx.ellipse(0, centerY + drawH * 0.06, drawW * 0.56, drawH * 0.48, 0, 0, Math.PI * 2);
    ctx.fill();

    // Rolling surface caustic shimmer arcs washing over the whale's brow
    ctx.strokeStyle = 'rgba(186, 242, 255, 0.28)';
    ctx.lineWidth = 2.2;
    for (let i = 0; i < 3; i++) {
      const p = (t * 0.42 + i * 0.33) % 1;
      const y = centerY - drawH * 0.3 + p * drawH * 0.65;
      const a = Math.sin(p * Math.PI) * 0.34;
      ctx.strokeStyle = `rgba(218, 250, 255, ${a})`;
      ctx.beginPath();
      ctx.moveTo(-drawW * 0.32, y + Math.sin(t * 2 + i) * 4);
      ctx.quadraticCurveTo(0, y - 9 + Math.cos(t * 2.4 + i) * 3, drawW * 0.32, y + Math.sin(t * 2.2 + i) * 4);
      ctx.stroke();
    }
  } else {
    // Sea lion & Giant fish: clear overlapping turquoise water sheet across bottom half
    const rx = type === 'sea_lion' ? drawW * 0.46 : drawW * 0.42;
    const veilH = drawH * 0.28;
    const veilGrad = ctx.createLinearGradient(0, waterlineY - 10, 0, waterlineY + veilH);
    veilGrad.addColorStop(0, 'rgba(18, 132, 156, 0.02)');
    veilGrad.addColorStop(0.32, 'rgba(14, 112, 134, 0.42)');
    veilGrad.addColorStop(0.75, 'rgba(8, 76, 96, 0.56)');
    veilGrad.addColorStop(1, 'rgba(6, 56, 74, 0)');
    ctx.fillStyle = veilGrad;
    ctx.beginPath();
    ctx.ellipse(0, waterlineY + veilH * 0.36, rx, veilH * 0.65, 0, 0, Math.PI * 2);
    ctx.fill();

    // Subtle glowing turquoise caustic lines shimmering on top of submerged chest/base
    ctx.lineWidth = 1.8;
    for (let i = 0; i < 4; i++) {
      const waveX = Math.sin(t * 2.5 + i * 1.4) * 14;
      const wy = waterlineY + 8 + i * (veilH * 0.16);
      const ww = rx * (0.65 - i * 0.1);
      ctx.strokeStyle = `rgba(186, 245, 255, ${0.32 - i * 0.06})`;
      ctx.beginPath();
      ctx.moveTo(-ww + waveX, wy);
      ctx.quadraticCurveTo(waveX, wy + Math.sin(t * 4 + i) * 5, ww + waveX, wy);
      ctx.stroke();
    }
  }
  ctx.restore();
}

function drawWaterlineFoamAndSplash(
  ctx: CanvasRenderingContext2D,
  type: BossType,
  drawW: number,
  drawH: number,
  centerY: number,
  waterlineY: number,
  t: number,
  entry: number,
  overhead: boolean,
): void {
  ctx.save();
  const surgeBoost = entry < 0.7 ? 1 + (1 - entry / 0.7) * 0.65 : 1;

  if (overhead) {
    // Organic V-wake foam pushed outward around humpback whale head & tubercles
    const bowY = centerY - drawH * 0.44;
    ctx.strokeStyle = `rgba(240, 253, 255, ${Math.min(0.88, 0.56 * surgeBoost)})`;
    ctx.lineWidth = 4.2 * surgeBoost;
    ctx.lineCap = 'round';
    ctx.beginPath();
    ctx.moveTo(-drawW * 0.36, centerY - drawH * 0.02);
    ctx.quadraticCurveTo(-drawW * 0.24, bowY - 4, 0, bowY - 10 + Math.sin(t * 3.5) * 2.5);
    ctx.quadraticCurveTo(drawW * 0.24, bowY - 4, drawW * 0.36, centerY - drawH * 0.02);
    ctx.stroke();

    // Soft bubbling foam pockets around pectoral flipper waterline
    const flipperSpots = [-0.36, -0.26, -0.18, 0.18, 0.26, 0.36];
    for (let i = 0; i < flipperSpots.length; i++) {
      const fx = drawW * flipperSpots[i] + Math.sin(t * 3 + i) * 4;
      const fy = centerY + Math.abs(flipperSpots[i]) * drawH * 0.24 + Math.cos(t * 2.6 + i) * 3;
      const fr = (6 + (i % 3) * 3.5) * surgeBoost;
      const fg = ctx.createRadialGradient(fx, fy, 1, fx, fy, fr);
      fg.addColorStop(0, 'rgba(240, 253, 255, 0.75)');
      fg.addColorStop(0.55, 'rgba(186, 238, 250, 0.35)');
      fg.addColorStop(1, 'rgba(186, 238, 250, 0)');
      ctx.fillStyle = fg;
      ctx.beginPath();
      ctx.arc(fx, fy, fr, 0, Math.PI * 2);
      ctx.fill();
    }
  } else {
    // Curved undulating white foam crest wrapping right across the animal's chest/waterline!
    const spanX = type === 'sea_lion' ? drawW * 0.44 : drawW * 0.42;
    const curveDrop = type === 'sea_lion' ? 14 : 10;

    // Back halo wash
    ctx.strokeStyle = `rgba(186, 238, 250, ${Math.min(0.68, 0.42 * surgeBoost)})`;
    ctx.lineWidth = 14 * surgeBoost;
    ctx.lineCap = 'round';
    ctx.beginPath();
    ctx.moveTo(-spanX, waterlineY - 4);
    ctx.quadraticCurveTo(0, waterlineY + curveDrop + Math.sin(t * 4.2) * 3, spanX, waterlineY - 4);
    ctx.stroke();

    // Crisp sunlit white foam crest line
    ctx.strokeStyle = `rgba(248, 253, 255, ${Math.min(0.95, 0.78 * surgeBoost)})`;
    ctx.lineWidth = 4.2 * surgeBoost;
    ctx.beginPath();
    ctx.moveTo(-spanX * 0.94, waterlineY - 2);
    ctx.quadraticCurveTo(0, waterlineY + curveDrop - 2 + Math.sin(t * 4.8) * 3, spanX * 0.94, waterlineY - 2);
    ctx.stroke();

    // Frothy organic bubbles clustered along contact line
    const bubbleCount = 11;
    for (let i = 0; i < bubbleCount; i++) {
      const k = i / (bubbleCount - 1) - 0.5;
      const bx = k * spanX * 1.9 + Math.sin(t * 3.8 + i * 2.1) * 4;
      const arch = (1 - 4 * k * k) * curveDrop;
      const by = waterlineY + arch + Math.cos(t * 4.5 + i * 1.7) * 3.5;
      const br = (5 + ((i * 7) % 5) * 1.6) * (0.85 + Math.sin(t * 5 + i) * 0.15) * surgeBoost;
      const bg = ctx.createRadialGradient(bx, by, 1, bx, by, br);
      bg.addColorStop(0, 'rgba(255, 255, 255, 0.88)');
      bg.addColorStop(0.55, 'rgba(186, 238, 250, 0.42)');
      bg.addColorStop(1, 'rgba(186, 238, 250, 0)');
      ctx.fillStyle = bg;
      ctx.beginPath();
      ctx.arc(bx, by, br, 0, Math.PI * 2);
      ctx.fill();
    }
  }

  // Animated airborne splash droplets bursting off the animal during breach & bob
  const dropCount = entry < 0.85 ? 14 : 6;
  for (let i = 0; i < dropCount; i++) {
    const cycle = (t * (entry < 0.85 ? 1.8 : 0.85) + i * 0.19) % 1;
    const side = i % 2 === 0 ? 1 : -1;
    const spread = (0.18 + ((i * 13) % 10) * 0.032) * drawW;
    const dx = side * spread * (0.55 + cycle * 0.55);
    const arcLift = Math.sin(cycle * Math.PI) * (entry < 0.85 ? 46 : 20);
    const dy = (overhead ? centerY - drawH * 0.06 : waterlineY) - arcLift;
    const dr = (2.1 + (i % 3) * 1.1) * (1 - cycle * 0.5);
    ctx.fillStyle = `rgba(235, 251, 255, ${(1 - cycle) * 0.82})`;
    ctx.beginPath();
    ctx.arc(dx, dy, dr, 0, Math.PI * 2);
    ctx.fill();
  }

  ctx.restore();
}

/**
 * Draws the animated fishing net launched from the nearest perimeter orange trawler,
 * cinching tight around the captured boss and hauling it back toward the boat!
 */
export function drawNetCaptureAnimation(
  ctx: CanvasRenderingContext2D,
  type: BossType,
  cx: number,
  cy: number,
  ringR: number,
  shipX: number,
  shipY: number,
  progress: number, // 0..1
  timeSec: number,
): void {
  const clamped = Math.max(0, Math.min(1, progress));

  let curX = cx;
  let curY = cy;
  let netRadius = ringR * 0.76;
  let creatureScale = 1;
  let creatureAlpha = 1;

  if (clamped < 0.28) {
    const k = clamped / 0.28;
    const ease = 1 - (1 - k) ** 3;
    curX = shipX + (cx - shipX) * ease;
    curY = shipY + (cy - shipY) * ease;
    netRadius = ringR * (0.18 + ease * 0.68);
  } else if (clamped < 0.48) {
    const k = (clamped - 0.28) / 0.2;
    netRadius = ringR * (0.86 - k * 0.26);
  } else {
    const k = (clamped - 0.48) / 0.52;
    const ease = k * k * (3 - 2 * k);
    curX = cx + (shipX - cx) * ease;
    curY = cy + (shipY - cy) * ease;
    netRadius = ringR * (0.6 - ease * 0.42);
    creatureScale = Math.max(0.24, 1 - ease * 0.76);
    creatureAlpha = Math.max(0, 1 - ease * 0.92);
  }

  // Taut tow cables connecting orange trawler to net rim
  ctx.save();
  ctx.strokeStyle = 'rgba(241, 245, 249, 0.85)';
  ctx.lineWidth = 2.4;
  ctx.setLineDash([6, 3]);
  const angleToShip = Math.atan2(shipY - curY, shipX - curX);
  for (const offset of [-0.65, 0.65]) {
    const edgeX = curX + Math.cos(angleToShip + offset) * netRadius;
    const edgeY = curY + Math.sin(angleToShip + offset) * netRadius;
    ctx.beginPath();
    ctx.moveTo(shipX, shipY);
    ctx.lineTo(edgeX, edgeY);
    ctx.stroke();
  }
  ctx.setLineDash([]);
  ctx.restore();

  // Trailing white ocean foam wake
  if (clamped >= 0.42) {
    ctx.save();
    ctx.strokeStyle = `rgba(224, 250, 255, ${(1 - clamped) * 0.72})`;
    ctx.lineWidth = 11;
    ctx.lineCap = 'round';
    ctx.beginPath();
    ctx.moveTo(cx, cy);
    ctx.lineTo(curX, curY);
    ctx.stroke();
    ctx.restore();
  }

  // Draw the captured boss being hauled back inside the net
  drawBossCreature(ctx, {
    type,
    cx: curX,
    cy: curY,
    radius: ringR,
    timeSec,
    entryProgress: 1,
    hitFlash: clamped > 0.28 && clamped < 0.45 ? 0.35 : 0,
    hitsDone: 1,
    requiredHits: 1,
    scaleOverride: creatureScale,
    alphaOverride: creatureAlpha,
    disableRipples: true,
  });

  // Drawn diamond-mesh fishing net enveloping the boss
  ctx.save();
  ctx.translate(curX, curY);
  ctx.globalAlpha = Math.max(0.1, 1 - Math.max(0, clamped - 0.72) / 0.28);

  ctx.fillStyle = 'rgba(226, 232, 240, 0.14)';
  ctx.beginPath();
  ctx.arc(0, 0, netRadius, 0, Math.PI * 2);
  ctx.fill();

  ctx.save();
  ctx.beginPath();
  ctx.arc(0, 0, netRadius, 0, Math.PI * 2);
  ctx.clip();

  ctx.strokeStyle = 'rgba(255, 251, 235, 0.78)';
  ctx.lineWidth = 1.6;
  const step = Math.max(10, netRadius * 0.22);
  for (let d = -netRadius * 2; d <= netRadius * 2; d += step) {
    ctx.beginPath();
    ctx.moveTo(d, -netRadius);
    ctx.lineTo(d + netRadius * 2, netRadius);
    ctx.stroke();

    ctx.beginPath();
    ctx.moveTo(d, netRadius);
    ctx.lineTo(d + netRadius * 2, -netRadius);
    ctx.stroke();
  }
  ctx.restore();

  ctx.strokeStyle = '#fb9236';
  ctx.lineWidth = 4;
  ctx.beginPath();
  ctx.arc(0, 0, netRadius, 0, Math.PI * 2);
  ctx.stroke();

  const floatCount = 12;
  for (let i = 0; i < floatCount; i++) {
    const a = (i / floatCount) * Math.PI * 2 + clamped * 2;
    ctx.fillStyle = i % 2 === 0 ? '#ffffff' : '#f97316';
    ctx.beginPath();
    ctx.arc(Math.cos(a) * netRadius, Math.sin(a) * netRadius, 3.6, 0, Math.PI * 2);
    ctx.fill();
  }

  ctx.restore();
}
