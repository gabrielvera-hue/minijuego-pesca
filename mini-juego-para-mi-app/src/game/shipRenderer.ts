/**
 * Renders detailed industrial orange fishing trawlers from a STRICT 90° top-down
 * (overhead / cenital) perspective. Pre-baked onto offscreen canvases for 60 FPS mobile rendering.
 */

export interface ShipPlacement {
  nx: number; // Normalized screen X (0..1)
  ny: number; // Normalized screen Y (0..1)
  angleDeg: number; // Rotation angle in degrees
  scale: number;
  variant: 0 | 1 | 2;
  bobPhase: number;
  showWake: boolean;
}

function drawHullPath(ctx: CanvasRenderingContext2D, w: number, h: number): void {
  const hw = w * 0.5;
  const hh = h * 0.5;
  ctx.beginPath();
  // Pointed bow on right (+X), flat rounded industrial transom stern on left (-X)
  ctx.moveTo(-hw + 14, -hh * 0.88);
  ctx.lineTo(hw * 0.28, -hh);
  ctx.quadraticCurveTo(hw * 0.72, -hh * 0.96, hw, 0);
  ctx.quadraticCurveTo(hw * 0.72, hh * 0.96, hw * 0.28, hh);
  ctx.lineTo(-hw + 14, hh * 0.88);
  ctx.quadraticCurveTo(-hw, hh * 0.84, -hw, hh * 0.5);
  ctx.lineTo(-hw, -hh * 0.5);
  ctx.quadraticCurveTo(-hw, -hh * 0.84, -hw + 14, -hh * 0.88);
  ctx.closePath();
}

function bakeTrawlerSprite(variant: 0 | 1 | 2): HTMLCanvasElement {
  const canvas = document.createElement('canvas');
  canvas.width = 280;
  canvas.height = 140;
  const ctx = canvas.getContext('2d')!;
  ctx.translate(140, 70);

  const w = variant === 1 ? 222 : variant === 2 ? 196 : 210;
  const h = variant === 1 ? 74 : variant === 2 ? 66 : 70;
  const hw = w * 0.5;
  const hh = h * 0.5;

  // 1. Cast shadow onto ocean (consistent sun from top-left -> shadow down-right)
  ctx.save();
  ctx.translate(9, 13);
  drawHullPath(ctx, w + 4, h + 4);
  ctx.fillStyle = 'rgba(2, 22, 32, 0.44)';
  ctx.filter = 'blur(5px)';
  ctx.fill();
  ctx.restore();

  // 2. White subtle hull waterline foam edge
  ctx.save();
  drawHullPath(ctx, w + 10, h + 10);
  ctx.strokeStyle = 'rgba(210, 246, 255, 0.34)';
  ctx.lineWidth = 4;
  ctx.stroke();
  ctx.restore();

  // 3. Outer Industrial Orange Steel Hull
  ctx.save();
  drawHullPath(ctx, w, h);
  const hullGrad = ctx.createLinearGradient(0, -hh, 0, hh);
  hullGrad.addColorStop(0, '#fb8236');
  hullGrad.addColorStop(0.22, '#ea580c');
  hullGrad.addColorStop(0.75, '#c2410c');
  hullGrad.addColorStop(1, '#7c2d12');
  ctx.fillStyle = hullGrad;
  ctx.fill();

  // Black heavy rubber fender rim along hull perimeter
  ctx.strokeStyle = '#1e293b';
  ctx.lineWidth = 4.2;
  ctx.stroke();

  // Inner bright orange gunwale highlight
  drawHullPath(ctx, w - 10, h - 10);
  ctx.strokeStyle = 'rgba(255, 186, 125, 0.55)';
  ctx.lineWidth = 1.6;
  ctx.stroke();
  ctx.restore();

  // 4. Recessed Working Steel Deck
  ctx.save();
  drawHullPath(ctx, w - 18, h - 18);
  const deckGrad = ctx.createLinearGradient(-hw, -hh, hw, hh);
  deckGrad.addColorStop(0, '#475569');
  deckGrad.addColorStop(0.5, '#334155');
  deckGrad.addColorStop(1, '#1e293b');
  ctx.fillStyle = deckGrad;
  ctx.fill();
  ctx.clip();

  // Subtle industrial deck plating grid lines
  ctx.strokeStyle = 'rgba(15, 23, 42, 0.45)';
  ctx.lineWidth = 1;
  for (let x = -hw; x <= hw; x += 18) {
    ctx.beginPath();
    ctx.moveTo(x, -hh);
    ctx.lineTo(x, hh);
    ctx.stroke();
  }
  ctx.strokeStyle = 'rgba(148, 163, 184, 0.14)';
  for (let y = -hh; y <= hh; y += 12) {
    ctx.beginPath();
    ctx.moveTo(-hw, y);
    ctx.lineTo(hw, y);
    ctx.stroke();
  }

  // Painted stern working zone stripe (maritime orange/yellow industrial deck)
  ctx.fillStyle = variant === 2 ? '#9a3412' : '#c2410c';
  ctx.fillRect(-hw + 4, -hh + 10, 62, h - 20);
  ctx.strokeStyle = 'rgba(253, 224, 71, 0.45)';
  ctx.lineWidth = 1.5;
  ctx.strokeRect(-hw + 4, -hh + 10, 62, h - 20);

  // Orange cargo deck hatch on bow side
  ctx.fillStyle = '#d95314';
  ctx.fillRect(hw * 0.25, -hh * 0.48, 36, hh * 0.96);
  ctx.strokeStyle = '#1e293b';
  ctx.lineWidth = 2;
  ctx.strokeRect(hw * 0.25, -hh * 0.48, 36, hh * 0.96);
  ctx.strokeStyle = 'rgba(255, 237, 213, 0.32)';
  ctx.lineWidth = 1;
  ctx.strokeRect(hw * 0.25 + 4, -hh * 0.48 + 4, 28, hh * 0.96 - 8);
  ctx.restore();

  // 5. Industrial Trawl Net Drums & Coiled Nets (stern)
  ctx.save();
  // Drum frame shadow
  ctx.fillStyle = 'rgba(0,0,0,0.38)';
  ctx.fillRect(-hw + 22, -hh * 0.56 + 3, 26, hh * 1.12);

  // Metallic drum flanges
  ctx.fillStyle = '#cbd5e1';
  ctx.fillRect(-hw + 18, -hh * 0.56, 30, 5);
  ctx.fillRect(-hw + 18, hh * 0.56 - 5, 30, 5);

  // Coiled deep teal/blue fishing net inside drum
  const netGrad = ctx.createLinearGradient(-hw + 20, -hh * 0.48, -hw + 46, hh * 0.48);
  netGrad.addColorStop(0, '#0f766e');
  netGrad.addColorStop(0.5, '#115e59');
  netGrad.addColorStop(1, '#1e3a8a');
  ctx.fillStyle = netGrad;
  ctx.fillRect(-hw + 20, -hh * 0.48, 26, hh * 0.96);

  // Diagonal net mesh lines
  ctx.strokeStyle = 'rgba(226, 232, 240, 0.28)';
  ctx.lineWidth = 1;
  for (let i = -hh * 0.4; i < hh * 0.45; i += 6) {
    ctx.beginPath();
    ctx.moveTo(-hw + 20, i);
    ctx.lineTo(-hw + 46, i + 4);
    ctx.stroke();
  }
  ctx.restore();

  // 6. Stern A-Frame Metal Gantry Arch
  ctx.save();
  ctx.fillStyle = 'rgba(0,0,0,0.32)';
  ctx.fillRect(-hw + 7, -hh + 10, 12, h - 18);
  ctx.fillStyle = '#f8fafc';
  ctx.strokeStyle = '#0f172a';
  ctx.lineWidth = 1.6;
  ctx.fillRect(-hw + 4, -hh + 8, 9, h - 16);
  ctx.strokeRect(-hw + 4, -hh + 8, 9, h - 16);
  // Orange gantry cross-bar details
  ctx.fillStyle = '#ea580c';
  ctx.fillRect(-hw + 5, -hh + 16, 7, 10);
  ctx.fillRect(-hw + 5, hh - 26, 7, 10);
  ctx.restore();

  // 7. Side Rescue Life Rafts & Orange Buoys
  const buoyPositions = [
    { x: -16, y: -hh + 3 },
    { x: -16, y: hh - 3 },
  ];
  for (const b of buoyPositions) {
    ctx.fillStyle = '#f8fafc';
    ctx.beginPath();
    ctx.arc(b.x, b.y, 4.5, 0, Math.PI * 2);
    ctx.fill();
    ctx.strokeStyle = '#ea580c';
    ctx.lineWidth = 2.4;
    ctx.stroke();
  }

  // 8. Elevated White Bridge / Wheelhouse Superstructure
  const bx = variant === 1 ? -4 : -10;
  const bw = variant === 1 ? 58 : 52;
  const bh = variant === 1 ? 46 : 44;

  // Superstructure shadow onto deck
  ctx.fillStyle = 'rgba(2, 6, 23, 0.5)';
  ctx.fillRect(bx - bw * 0.5 + 5, -bh * 0.5 + 6, bw, bh);

  // Lower orange accommodation deck block
  ctx.fillStyle = '#ea580c';
  ctx.strokeStyle = '#0f172a';
  ctx.lineWidth = 1.8;
  ctx.beginPath();
  ctx.roundRect(bx - bw * 0.5, -bh * 0.5, bw, bh, 5);
  ctx.fill();
  ctx.stroke();

  // Upper crisp white bridge roof
  const uw = bw - 12;
  const uh = bh - 10;
  ctx.fillStyle = '#f8fafc';
  ctx.beginPath();
  ctx.roundRect(bx - uw * 0.5 + 4, -uh * 0.5, uw, uh, 4);
  ctx.fill();
  ctx.strokeStyle = '#334155';
  ctx.lineWidth = 1.5;
  ctx.stroke();

  // Front tinted bridge windshield edge (facing bow)
  ctx.fillStyle = '#0f172a';
  ctx.fillRect(bx + uw * 0.5 - 1, -uh * 0.36, 4.5, uh * 0.72);

  // Exhaust funnels behind bridge
  ctx.fillStyle = '#1e293b';
  ctx.strokeStyle = '#0f172a';
  ctx.lineWidth = 1.2;
  ctx.fillRect(bx - bw * 0.5 + 2, -13, 12, 8);
  ctx.fillRect(bx - bw * 0.5 + 2, 5, 12, 8);
  ctx.fillStyle = '#f97316';
  ctx.fillRect(bx - bw * 0.5 + 5, -11, 6, 4);
  ctx.fillRect(bx - bw * 0.5 + 5, 7, 6, 4);

  // Radar dome & central mast on roof
  ctx.fillStyle = 'rgba(15, 23, 42, 0.3)';
  ctx.beginPath();
  ctx.arc(bx + 7, 4, 8, 0, Math.PI * 2);
  ctx.fill();
  ctx.fillStyle = '#ffffff';
  ctx.strokeStyle = '#64748b';
  ctx.lineWidth = 1.2;
  ctx.beginPath();
  ctx.arc(bx + 4, 1, 7.5, 0, Math.PI * 2);
  ctx.fill();
  ctx.stroke();

  // Rotating radar bar
  ctx.fillStyle = '#ef4444';
  ctx.fillRect(bx - 6, -12, 16, 3.2);
  ctx.fillStyle = '#0f172a';
  ctx.beginPath();
  ctx.arc(bx + 4, 1, 2.5, 0, Math.PI * 2);
  ctx.fill();

  // 9. Articulated Industrial Hydraulic Crane Boom
  ctx.save();
  ctx.translate(bx + 18, variant === 2 ? -hh * 0.38 : hh * 0.34);
  ctx.rotate(variant === 2 ? 0.24 : -0.28);
  // Crane shadow
  ctx.fillStyle = 'rgba(0,0,0,0.34)';
  ctx.fillRect(0, 3, 48, 6);
  // Crane arm
  ctx.fillStyle = '#facc15';
  ctx.strokeStyle = '#1e293b';
  ctx.lineWidth = 1.2;
  ctx.fillRect(0, -3, 48, 6);
  ctx.strokeRect(0, -3, 48, 6);
  // Crane pivot hub
  ctx.fillStyle = '#ea580c';
  ctx.beginPath();
  ctx.arc(0, 0, 5.5, 0, Math.PI * 2);
  ctx.fill();
  ctx.stroke();
  ctx.restore();

  // 10. Bow tip anchor winch & bright safety hatch
  ctx.fillStyle = '#0f172a';
  ctx.beginPath();
  ctx.arc(hw - 20, 0, 5.5, 0, Math.PI * 2);
  ctx.fill();
  ctx.fillStyle = '#e2e8f0';
  ctx.fillRect(hw - 23, -1.8, 6, 3.6);

  // Port & Starboard navigation lights (subtle tiny dots on bridge wings)
  ctx.fillStyle = '#ef4444';
  ctx.beginPath();
  ctx.arc(bx + 14, -bh * 0.48, 2.2, 0, Math.PI * 2);
  ctx.fill();
  ctx.fillStyle = '#22c55e';
  ctx.beginPath();
  ctx.arc(bx + 14, bh * 0.48, 2.2, 0, Math.PI * 2);
  ctx.fill();

  return canvas;
}

export class FleetRenderer {
  private sprites: [HTMLCanvasElement, HTMLCanvasElement, HTMLCanvasElement];

  constructor() {
    this.sprites = [bakeTrawlerSprite(0), bakeTrawlerSprite(1), bakeTrawlerSprite(2)];
  }

  /**
   * Always uses vertical mobile portrait framing so ships encircle the central
   * fishing zone identically on phones and centered desktop preview.
   */
  public getPlacements(_width: number, _height: number): ShipPlacement[] {
    return [
      // Top-left trawler angled inward toward fishing zone
      { nx: 0.08, ny: 0.16, angleDeg: 26, scale: 0.56, variant: 0, bobPhase: 0.4, showWake: true },
      // Top-right trawler angled inward
      { nx: 0.94, ny: 0.18, angleDeg: 154, scale: 0.58, variant: 1, bobPhase: 2.1, showWake: true },
      // Bottom-left trawler flanking thumb zone
      { nx: 0.06, ny: 0.81, angleDeg: -32, scale: 0.58, variant: 2, bobPhase: 3.8, showWake: false },
      // Bottom-right trawler flanking thumb zone
      { nx: 0.95, ny: 0.79, angleDeg: -150, scale: 0.56, variant: 0, bobPhase: 5.0, showWake: true },
    ];
  }

  public draw(
    ctx: CanvasRenderingContext2D,
    width: number,
    height: number,
    timeSec: number,
  ): void {
    const placements = this.getPlacements(width, height);
    const scaleNorm = Math.max(0.76, Math.min(1.06, width / 390));

    for (const p of placements) {
      const sprite = this.sprites[p.variant];
      const bobX = Math.sin(timeSec * 0.55 + p.bobPhase) * 2.5;
      const bobY = Math.cos(timeSec * 0.42 + p.bobPhase) * 3.0;
      const swayDeg = Math.sin(timeSec * 0.35 + p.bobPhase) * 1.4;
      const finalScale = p.scale * scaleNorm;

      ctx.save();
      ctx.translate(p.nx * width + bobX, p.ny * height + bobY);
      ctx.rotate(((p.angleDeg + swayDeg) * Math.PI) / 180);

      // Animated subtle stern wake ripples in water
      if (p.showWake) {
        const wakePulse = (timeSec * 0.7 + p.bobPhase) % 1;
        ctx.save();
        ctx.scale(finalScale, finalScale);
        for (let i = 0; i < 2; i++) {
          const t = (wakePulse + i * 0.5) % 1;
          const alpha = (1 - t) * 0.28;
          ctx.strokeStyle = `rgba(218, 250, 255, ${alpha})`;
          ctx.lineWidth = 2.4 - t * 1.1;
          ctx.beginPath();
          ctx.ellipse(-108 - t * 22, 0, 14 + t * 20, 18 + t * 16, 0, Math.PI * 0.58, Math.PI * 1.42);
          ctx.stroke();
        }
        ctx.restore();
      }

      const dw = sprite.width * finalScale;
      const dh = sprite.height * finalScale;
      ctx.drawImage(sprite, -dw * 0.5, -dh * 0.5, dw, dh);
      ctx.restore();
    }
  }
}
