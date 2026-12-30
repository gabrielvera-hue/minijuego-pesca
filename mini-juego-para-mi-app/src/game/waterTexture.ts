import { createSeededRandom } from './dailySeed.ts';

interface Point {
  x: number;
  y: number;
}

/**
 * Generates a seamless tileable cellular Voronoi caustic light network texture
 * matching the reference image's crisp polygonal aqua-white web over deep turquoise ocean.
 */
function buildVoronoiCausticTile(size: number, cellCount: number, seed: number, lineSharpness: number): HTMLCanvasElement {
  const canvas = document.createElement('canvas');
  canvas.width = size;
  canvas.height = size;
  const ctx = canvas.getContext('2d')!;
  const img = ctx.createImageData(size, size);
  const data = img.data;

  const rand = createSeededRandom(seed);
  const pts: Point[] = [];
  for (let i = 0; i < cellCount; i++) {
    pts.push({
      x: rand() * size,
      y: rand() * size,
    });
  }

  // Spatial bucket grid for blazing fast O(1) neighbor lookups while baking
  const gridDim = Math.max(4, Math.ceil(Math.sqrt(cellCount)));
  const cellSize = size / gridDim;
  const buckets: Point[][] = Array.from({ length: gridDim * gridDim }, () => []);
  for (const p of pts) {
    const gx = Math.min(gridDim - 1, Math.floor(p.x / cellSize));
    const gy = Math.min(gridDim - 1, Math.floor(p.y / cellSize));
    buckets[gy * gridDim + gx].push(p);
  }

  const maxEdgeDist = size / Math.sqrt(cellCount) * 0.55;

  for (let y = 0; y < size; y++) {
    const gy = Math.floor(y / cellSize);
    for (let x = 0; x < size; x++) {
      const gx = Math.floor(x / cellSize);

      let d1 = 1e9;
      let d2 = 1e9;

      // Seamless toroidal 3x3 bucket neighborhood
      for (let oy = -2; oy <= 2; oy++) {
        let ny = gy + oy;
        let wrapY = 0;
        if (ny < 0) {
          ny += gridDim;
          wrapY = -size;
        } else if (ny >= gridDim) {
          ny -= gridDim;
          wrapY = size;
        }
        for (let ox = -2; ox <= 2; ox++) {
          let nx = gx + ox;
          let wrapX = 0;
          if (nx < 0) {
            nx += gridDim;
            wrapX = -size;
          } else if (nx >= gridDim) {
            nx -= gridDim;
            wrapX = size;
          }
          const list = buckets[ny * gridDim + nx];
          for (let k = 0; k < list.length; k++) {
            const p = list[k];
            const dx = p.x + wrapX - x;
            const dy = p.y + wrapY - y;
            const dist = Math.sqrt(dx * dx + dy * dy);
            if (dist < d1) {
              d2 = d1;
              d1 = dist;
            } else if (dist < d2) {
              d2 = dist;
            }
          }
        }
      }

      // Ridge distance (F2 - F1) creates the signature sharp cellular light network!
      const edge = d2 - d1;
      const ridge = Math.max(0, 1 - edge / (maxEdgeDist * lineSharpness));
      const crispWeb = ridge ** 3.6;

      // Subtle glowing halo near ridges + softer cell-interior shimmer
      const softHalo = Math.max(0, 1 - edge / (maxEdgeDist * 0.58)) ** 2.2 * 0.24;
      const intensity = Math.min(1, crispWeb * 0.92 + softHalo);

      // Tint toward crisp sunlit aqua-white
      const idx = (y * size + x) * 4;
      data[idx] = 178 + Math.round(77 * crispWeb);     // R
      data[idx + 1] = 236 + Math.round(19 * crispWeb); // G
      data[idx + 2] = 248 + Math.round(7 * crispWeb);  // B
      data[idx + 3] = Math.round(intensity * 195);     // A
    }
  }

  ctx.putImageData(img, 0, 0);
  return canvas;
}

/**
 * Generates dappled underwater turquoise depth clouds to break uniformity organically.
 */
function buildDepthNoiseTile(size: number, seed: number): HTMLCanvasElement {
  const canvas = document.createElement('canvas');
  canvas.width = size;
  canvas.height = size;
  const ctx = canvas.getContext('2d')!;
  const rand = createSeededRandom(seed);

  ctx.clearRect(0, 0, size, size);

  for (let i = 0; i < 42; i++) {
    const x = rand() * size;
    const y = rand() * size;
    const r = size * (0.14 + rand() * 0.22);
    const isLight = rand() > 0.45;
    const color = isLight ? 'rgba(38, 178, 198, 0.14)' : 'rgba(4, 34, 48, 0.18)';

    // Draw wrapped across tile boundaries for seamless tiling
    for (let oy = -1; oy <= 1; oy++) {
      for (let ox = -1; ox <= 1; ox++) {
        const cx = x + ox * size;
        const cy = y + oy * size;
        if (cx + r < 0 || cx - r > size || cy + r < 0 || cy - r > size) continue;
        const grad = ctx.createRadialGradient(cx, cy, r * 0.08, cx, cy, r);
        grad.addColorStop(0, color);
        grad.addColorStop(1, 'rgba(0,0,0,0)');
        ctx.fillStyle = grad;
        ctx.beginPath();
        ctx.arc(cx, cy, r, 0, Math.PI * 2);
        ctx.fill();
      }
    }
  }

  return canvas;
}

interface Sparkle {
  nx: number;
  ny: number;
  phase: number;
  speed: number;
  size: number;
}

interface WaveFoamBand {
  nx: number;
  ny: number;
  widthRatio: number;
  heightPx: number;
  angle: number;
  speedX: number;
  speedY: number;
  alpha: number;
}

export class OceanWaterRenderer {
  private causticPrimary: HTMLCanvasElement;
  private causticSecondary: HTMLCanvasElement;
  private depthTile: HTMLCanvasElement;
  private sparkles: Sparkle[] = [];
  private foamBands: WaveFoamBand[] = [];

  constructor() {
    // Baked once on init — crisp polygonal Voronoi caustics matching the reference image
    this.causticPrimary = buildVoronoiCausticTile(384, 58, 4099, 0.24);
    this.causticSecondary = buildVoronoiCausticTile(320, 44, 7919, 0.29);
    this.depthTile = buildDepthNoiseTile(256, 1337);

    const rand = createSeededRandom(2026);
    for (let i = 0; i < 48; i++) {
      this.sparkles.push({
        nx: rand(),
        ny: rand(),
        phase: rand() * Math.PI * 2,
        speed: 1.2 + rand() * 2.2,
        size: 1.2 + rand() * 2.1,
      });
    }

    // Subtle organic curving foam swells like the reference ocean crests
    this.foamBands = [
      { nx: 0.25, ny: 0.14, widthRatio: 0.65, heightPx: 54, angle: -0.08, speedX: 0.008, speedY: 0.006, alpha: 0.22 },
      { nx: 0.72, ny: 0.22, widthRatio: 0.58, heightPx: 48, angle: 0.12, speedX: -0.006, speedY: 0.007, alpha: 0.18 },
      { nx: 0.85, ny: 0.52, widthRatio: 0.42, heightPx: 40, angle: -0.15, speedX: -0.009, speedY: 0.004, alpha: 0.16 },
      { nx: 0.18, ny: 0.76, widthRatio: 0.52, heightPx: 44, angle: 0.06, speedX: 0.007, speedY: 0.005, alpha: 0.14 },
    ];
  }

  public draw(ctx: CanvasRenderingContext2D, width: number, height: number, timeSec: number): void {
    // 1. Deep turquoise-to-petrol base ocean gradient matching reference image
    const baseGrad = ctx.createLinearGradient(0, 0, 0, height);
    baseGrad.addColorStop(0, '#138295');
    baseGrad.addColorStop(0.24, '#0f7386');
    baseGrad.addColorStop(0.56, '#0c5c70');
    baseGrad.addColorStop(0.84, '#094356');
    baseGrad.addColorStop(1, '#062f40');
    ctx.fillStyle = baseGrad;
    ctx.fillRect(0, 0, width, height);

    // 2. Soft sunlit center pool to give natural overhead lighting & readability for the ring
    const sunGrad = ctx.createRadialGradient(
      width * 0.5,
      height * 0.44,
      Math.min(width, height) * 0.04,
      width * 0.5,
      height * 0.46,
      Math.max(width, height) * 0.65,
    );
    sunGrad.addColorStop(0, 'rgba(38, 173, 189, 0.28)');
    sunGrad.addColorStop(0.5, 'rgba(18, 125, 145, 0.08)');
    sunGrad.addColorStop(1, 'rgba(4, 24, 34, 0.36)');
    ctx.fillStyle = sunGrad;
    ctx.fillRect(0, 0, width, height);

    // 3. Drifting dappled underwater depth clouds
    const dSize = 320;
    const dx1 = (timeSec * 9) % dSize;
    const dy1 = (timeSec * 6) % dSize;
    ctx.save();
    ctx.globalAlpha = 0.85;
    this.drawTiled(ctx, this.depthTile, width, height, dSize, dSize, dx1, dy1);
    ctx.restore();

    // 4. Primary crisp polygonal Voronoi caustic network (the signature water look!)
    const tile1 = Math.max(250, Math.min(360, Math.round(Math.min(width, height) * 0.58)));
    const ox1 = Math.sin(timeSec * 0.22) * 28 + (timeSec * 12) % tile1;
    const oy1 = Math.cos(timeSec * 0.19) * 22 + (timeSec * 9) % tile1;
    ctx.save();
    ctx.globalCompositeOperation = 'screen';
    ctx.globalAlpha = 0.54 + Math.sin(timeSec * 0.7) * 0.06;
    this.drawTiled(ctx, this.causticPrimary, width, height, tile1, tile1, ox1, oy1);
    ctx.restore();

    // 5. Secondary offset caustic web drifting at a counter-angle for organic refraction shimmer
    const tile2 = Math.round(tile1 * 0.78);
    const ox2 = (-timeSec * 14 + Math.cos(timeSec * 0.31) * 18) % tile2;
    const oy2 = (timeSec * 11 + Math.sin(timeSec * 0.27) * 16) % tile2;
    ctx.save();
    ctx.globalCompositeOperation = 'screen';
    ctx.globalAlpha = 0.34 + Math.cos(timeSec * 0.55) * 0.05;
    this.drawTiled(ctx, this.causticSecondary, width, height, tile2, tile2, ox2, oy2);
    ctx.restore();

    // 6. Soft drifting translucent wave crest foam bands near edges/top
    ctx.save();
    ctx.globalCompositeOperation = 'screen';
    for (const band of this.foamBands) {
      const bx = (((band.nx + timeSec * band.speedX) % 1.3) + 1.3) % 1.3 - 0.15;
      const by = (((band.ny + timeSec * band.speedY) % 1.2) + 1.2) % 1.2 - 0.1;
      const cx = bx * width;
      const cy = by * height;
      const rw = width * band.widthRatio;
      const rh = band.heightPx;

      ctx.save();
      ctx.translate(cx, cy);
      ctx.rotate(band.angle + Math.sin(timeSec * 0.4 + phaseSeed(band)) * 0.03);
      const grad = ctx.createRadialGradient(0, 0, rh * 0.1, 0, 0, rw * 0.5);
      grad.addColorStop(0, `rgba(218, 248, 255, ${band.alpha})`);
      grad.addColorStop(0.55, `rgba(148, 226, 240, ${band.alpha * 0.42})`);
      grad.addColorStop(1, 'rgba(148, 226, 240, 0)');
      ctx.scale(1, rh / (rw * 0.5));
      ctx.fillStyle = grad;
      ctx.beginPath();
      ctx.arc(0, 0, rw * 0.5, 0, Math.PI * 2);
      ctx.fill();
      ctx.restore();
    }
    ctx.restore();

    // 7. Crisp delicate specular sun glints scattered across water surface
    ctx.save();
    ctx.globalCompositeOperation = 'screen';
    for (const s of this.sparkles) {
      const twinkle = Math.max(0, Math.sin(timeSec * s.speed + s.phase));
      if (twinkle < 0.55) continue;
      const alpha = ((twinkle - 0.55) / 0.45) * 0.72;
      const sx = s.nx * width + Math.sin(timeSec * 0.4 + s.phase) * 8;
      const sy = s.ny * height + Math.cos(timeSec * 0.35 + s.phase) * 6;
      const r = s.size * (0.7 + alpha * 0.6);

      ctx.fillStyle = `rgba(235, 252, 255, ${alpha})`;
      ctx.beginPath();
      ctx.arc(sx, sy, r, 0, Math.PI * 2);
      ctx.fill();
    }
    ctx.restore();

    // 8. Soft deep vignette around outer rim so orange ships pop with crisp separation
    const vig = ctx.createRadialGradient(
      width * 0.5,
      height * 0.5,
      Math.min(width, height) * 0.36,
      width * 0.5,
      height * 0.5,
      Math.hypot(width, height) * 0.62,
    );
    vig.addColorStop(0, 'rgba(0,0,0,0)');
    vig.addColorStop(1, 'rgba(2, 22, 32, 0.42)');
    ctx.fillStyle = vig;
    ctx.fillRect(0, 0, width, height);
  }

  private drawTiled(
    ctx: CanvasRenderingContext2D,
    tile: HTMLCanvasElement,
    viewW: number,
    viewH: number,
    tileW: number,
    tileH: number,
    offsetX: number,
    offsetY: number,
  ): void {
    const startX = ((offsetX % tileW) + tileW) % tileW - tileW;
    const startY = ((offsetY % tileH) + tileH) % tileH - tileH;
    for (let y = startY; y < viewH; y += tileH) {
      for (let x = startX; x < viewW; x += tileW) {
        ctx.drawImage(tile, x, y, tileW, tileH);
      }
    }
  }
}

function phaseSeed(band: WaveFoamBand): number {
  return band.nx * 10 + band.ny * 7;
}
