import {
  drawBossCreature,
  drawNetCaptureAnimation,
  preloadBossImages,
} from './bossRenderer.ts';
import {
  GAME_DURATION_MS,
  MAX_LIVES,
  getAngularDistanceDeg,
  getBossForProgress,
  getComboMultiplier,
  getFishLifetimeMs,
  getIndicatorSpeedDegPerSec,
  getNextBossByStage,
  normalizeAngle,
  type BossConfig,
  type BossType,
  type GameMode,
  type HitGrade,
} from './constants.ts';
import { generateFishSequence, type FishSpawnSpec } from './dailySeed.ts';
import { drawTargetFish } from './fishRenderer.ts';
import {
  calculateAccuracyPct,
  classifyAngleDiff,
  computeShotPoints,
  type MatchEvent,
  type MatchStats,
} from './scoring.ts';
import { FleetRenderer } from './shipRenderer.ts';
import { soundEngine } from './soundEngine.ts';
import { OceanWaterRenderer } from './waterTexture.ts';

export type EnginePhase =
  | 'IDLE'
  | 'COUNTDOWN'
  | 'PLAYING'
  | 'REVIVE_OFFER'
  | 'REVIVE_COUNTDOWN'
  | 'ENDED';

export interface ActiveBossHud {
  type: BossType;
  label: string;
  hitsDone: number;
  requiredHits: number;
}

export interface HudSnapshot {
  phase: EnginePhase;
  mode: GameMode;
  devInfiniteLives: boolean;
  countdownValue: number; // 3, 2, 1, 0
  remainingMs: number;
  score: number;
  lives: number;
  extraLifeActive: boolean;
  combo: number;
  multiplier: number;
  catches: number;
  fishSinceLastBoss: number;
  bossStage: number;
  nextBossLabel: string | null;
  nextBossTarget: number | null;
  activeBoss: ActiveBossHud | null;
  lastGrade: HitGrade | null;
  lastGradeSeq: number;
  lostLifeSeq: number;
  sharkAchievementSeq: number;
}

export interface EngineMatchResult {
  mode: GameMode;
  stats: MatchStats;
  events: MatchEvent[];
  capturedShark: boolean;
  extraLifeUsed: boolean;
}

interface Particle {
  x: number;
  y: number;
  vx: number;
  vy: number;
  life: number;
  maxLife: number;
  size: number;
  color: string;
}

interface Shockwave {
  x: number;
  y: number;
  radius: number;
  maxRadius: number;
  life: number;
  maxLife: number;
  color: string;
  lineWidth: number;
}

interface FloatingText {
  x: number;
  y: number;
  vy: number;
  text: string;
  subText?: string;
  color: string;
  life: number;
  maxLife: number;
  scale: number;
}

interface ActiveFish {
  spec: FishSpawnSpec;
  spawnElapsedMs: number;
  lifetimeMs: number;
}

interface ActiveBossState {
  config: BossConfig;
  hitsDone: number;
  targetAngle: number;
  spawnElapsedMs: number;
  lastHitElapsedMs: number;
  hitFlash: number;
}

interface NetCaptureAnim {
  type: BossType;
  progress: number; // 0..1
  durationSec: number;
  shipX: number;
  shipY: number;
}

interface EscapingBossAnim {
  type: BossType;
  progress: number; // 0..1 diving back down
}

interface EngineCallbacks {
  onHudUpdate: (snapshot: HudSnapshot) => void;
  onMatchEnd: (result: EngineMatchResult) => void;
}

export class DailyFishingEngine {
  private canvas: HTMLCanvasElement;
  private ctx: CanvasRenderingContext2D;
  private callbacks: EngineCallbacks;

  private water: OceanWaterRenderer;
  private fleet: FleetRenderer;

  private rafId: number | null = null;
  private lastFrameMs = 0;
  private ambientTimeSec = 0;

  private viewWidth = 390;
  private viewHeight = 844;
  private dpr = 1;

  // Game state
  private phase: EnginePhase = 'IDLE';
  private mode: GameMode = 'official';
  private devInfiniteLives = false;
  private sequence: FishSpawnSpec[] = [];
  private nextFishCursor = 0;
  private activeFish: ActiveFish | null = null;
  private waitSpawnMs = 0;

  // Boss encounters state (ordered: giant_fish -> sea_lion -> buff_shrimp -> manta_ray -> shark)
  private bossStage = 0; // Index in BOSS_SEQUENCE (0..4; 5 = all captured)
  private fishSinceLastBoss = 0; // Always resets to 0 after capturing a boss (3 fish gap!)
  private sharkAchievementSeq = 0;
  private capturedSharkInMatch = false;
  private usedExtraLife = false;
  private activeBoss: ActiveBossState | null = null;
  private netCaptureAnim: NetCaptureAnim | null = null;
  private escapingBossAnim: EscapingBossAnim | null = null;

  private countdownMs = 0;
  private lastCountdownShown = 4;

  private elapsedMs = 0;
  private indicatorAngle = 0; // 0..360 continuous, never resets on fish spawn!
  private trailAngles: number[] = [];

  private score = 0;
  private lives = MAX_LIVES;
  private catches = 0;
  private perfects = 0;
  private excellents = 0;
  private goods = 0;
  private misses = 0;
  private opportunities = 0;
  private consecutivePerfects = 0;
  private maxCombo = 0;
  private totalCaptureTimeMs = 0;
  private events: MatchEvent[] = [];

  private lastGrade: HitGrade | null = null;
  private lastGradeSeq = 0;
  private lostLifeSeq = 0;

  // Juice / feedback effects
  private particles: Particle[] = [];
  private shockwaves: Shockwave[] = [];
  private floatingTexts: FloatingText[] = [];
  private shakeTimer = 0;
  private shakeIntensity = 0;
  private flashAlpha = 0;
  private flashColor = '#fde047';

  // HUD throttling so React only re-renders on meaningful changes
  private lastHudPushMs = 0;
  private lastRoundedTimerTenths = -1;

  constructor(canvas: HTMLCanvasElement, callbacks: EngineCallbacks) {
    this.canvas = canvas;
    const context = canvas.getContext('2d', { alpha: false });
    if (!context) {
      throw new Error('Could not acquire 2D canvas context');
    }
    this.ctx = context;
    this.callbacks = callbacks;

    this.water = new OceanWaterRenderer();
    this.fleet = new FleetRenderer();
    preloadBossImages();

    this.resize();
  }

  public startLoop(): void {
    if (this.rafId !== null) return;
    this.lastFrameMs = performance.now();
    const loop = (now: number) => {
      const rawDt = now - this.lastFrameMs;
      this.lastFrameMs = now;
      const dtMs = Math.min(50, Math.max(0, rawDt));
      this.update(dtMs, now);
      this.render();
      this.rafId = requestAnimationFrame(loop);
    };
    this.rafId = requestAnimationFrame(loop);
  }

  public destroy(): void {
    if (this.rafId !== null) {
      cancelAnimationFrame(this.rafId);
      this.rafId = null;
    }
    this.particles = [];
    this.shockwaves = [];
    this.floatingTexts = [];
    this.activeFish = null;
    this.activeBoss = null;
    this.netCaptureAnim = null;
    this.escapingBossAnim = null;
  }

  public resize(): void {
    const parent = this.canvas.parentElement;
    const rect = parent ? parent.getBoundingClientRect() : this.canvas.getBoundingClientRect();
    const w = Math.max(240, Math.round(rect.width || 390));
    const h = Math.max(360, Math.round(rect.height || 844));
    this.dpr = Math.min(2, window.devicePixelRatio || 1);
    this.viewWidth = w;
    this.viewHeight = h;
    this.canvas.width = Math.round(w * this.dpr);
    this.canvas.height = Math.round(h * this.dpr);
    this.ctx.setTransform(this.dpr, 0, 0, this.dpr, 0, 0);
  }

  public returnToIdle(): void {
    this.phase = 'IDLE';
    this.activeFish = null;
    this.activeBoss = null;
    this.netCaptureAnim = null;
    this.escapingBossAnim = null;
    this.trailAngles = [];
    this.particles = [];
    this.shockwaves = [];
    this.floatingTexts = [];
    this.pushHud(true);
  }

  public startMatch(
    mode: GameMode,
    seedKey: string,
    options?: { devInfiniteLives?: boolean },
  ): void {
    soundEngine.unlock();
    this.mode = mode;
    this.devInfiniteLives = mode === 'practice' && Boolean(options?.devInfiniteLives);
    this.sequence = generateFishSequence(seedKey, this.devInfiniteLives ? 300 : 90);
    this.nextFishCursor = 0;
    this.activeFish = null;
    this.waitSpawnMs = 0;

    this.bossStage = 0;
    this.fishSinceLastBoss = 0;
    this.capturedSharkInMatch = false;
    this.usedExtraLife = false;
    this.activeBoss = null;
    this.netCaptureAnim = null;
    this.escapingBossAnim = null;

    this.elapsedMs = 0;
    this.indicatorAngle = 0;
    this.trailAngles = [];

    this.score = 0;
    this.lives = MAX_LIVES;
    this.catches = 0;
    this.perfects = 0;
    this.excellents = 0;
    this.goods = 0;
    this.misses = 0;
    this.opportunities = 0;
    this.consecutivePerfects = 0;
    this.maxCombo = 0;
    this.totalCaptureTimeMs = 0;
    this.events = [];

    this.lastGrade = null;
    this.particles = [];
    this.shockwaves = [];
    this.floatingTexts = [];
    this.shakeTimer = 0;
    this.flashAlpha = 0;

    this.phase = 'COUNTDOWN';
    this.countdownMs = 3000;
    this.lastCountdownShown = 4;
    this.lastRoundedTimerTenths = -1;
    this.pushHud(true);
  }

  private getArenaGeometry(): { cx: number; cy: number; radius: number } {
    const cx = this.viewWidth * 0.5;
    const cy = this.viewHeight * (this.phase === 'IDLE' ? 0.43 : 0.48);
    const maxW = this.viewWidth * 0.36;
    const maxH = this.viewHeight * 0.21;
    const radius = Math.max(96, Math.min(162, Math.min(maxW, maxH)));
    return { cx, cy, radius };
  }

  private getPointOnRing(angleDeg: number, radiusOverride?: number): { x: number; y: number } {
    const { cx, cy, radius } = this.getArenaGeometry();
    const r = radiusOverride ?? radius;
    const rad = ((angleDeg - 90) * Math.PI) / 180;
    return {
      x: cx + Math.cos(rad) * r,
      y: cy + Math.sin(rad) * r,
    };
  }

  private getNextBossTargetAngle(prevAngle: number): number {
    // Pick a crisp offset (105..220 deg away) so player always has clean sightline
    const step = 110 + Math.floor(Math.random() * 115);
    return normalizeAngle(prevAngle + step);
  }

  private spawnBoss(config: BossConfig): void {
    const { cx, cy, radius } = this.getArenaGeometry();
    const startAngle = normalizeAngle(this.indicatorAngle + 150);
    this.activeBoss = {
      config,
      hitsDone: 0,
      targetAngle: startAngle,
      spawnElapsedMs: this.elapsedMs,
      lastHitElapsedMs: this.elapsedMs,
      hitFlash: 0,
    };
    const isFinalTier = Boolean(config.isFinalTier);
    const isShark = config.type === 'shark';
    const isShrimp = config.type === 'buff_shrimp';
    const primaryWaveColor = isShark
      ? '#fca5a5'
      : isShrimp
        ? '#fdba74'
        : isFinalTier
          ? '#7dd3fc'
          : '#38bdf8';
    const titleColor = isShark ? '#fecaca' : isShrimp ? '#fed7aa' : '#fde047';

    soundEngine.playBossSpawn(config.type);
    this.shockwaves.push({
      x: cx,
      y: cy,
      radius: 16,
      maxRadius: radius + (isShark ? 84 : isFinalTier ? 66 : 34),
      life: 0,
      maxLife: isFinalTier ? 0.88 : 0.55,
      color: primaryWaveColor,
      lineWidth: isFinalTier ? 7.5 : 5,
    });
    if (isFinalTier) {
      this.shockwaves.push({
        x: cx,
        y: cy,
        radius: 6,
        maxRadius: radius + (isShark ? 112 : 94),
        life: 0,
        maxLife: 1.08,
        color: isShark ? 'rgba(248, 113, 113, 0.72)' : isShrimp ? 'rgba(251, 146, 60, 0.72)' : 'rgba(186, 230, 253, 0.72)',
        lineWidth: 4.8,
      });
    }
    this.floatingTexts.push({
      x: cx,
      y: cy - radius * 0.45,
      vy: -26,
      text: `¡${config.label.toUpperCase()}!`,
      subText: isFinalTier ? `¡JEFE FINAL! · ${config.requiredHits} golpes` : `Acierta ${config.requiredHits} veces`,
      color: titleColor,
      life: 0,
      maxLife: isFinalTier ? 1.75 : 1.35,
      scale: isShark ? 1.36 : isFinalTier ? 1.3 : 1.24,
    });
    this.shakeTimer = isShark ? 1.05 : isFinalTier ? 0.82 : 0.25;
    this.shakeIntensity = isShark ? 15 : isFinalTier ? 12.5 : 6.5;
    if (isFinalTier) {
      this.flashAlpha = 0.2;
      this.flashColor = isShark ? '#ef4444' : isShrimp ? '#fb9236' : '#38bdf8';
    }
    this.pushHud(true);
  }

  /**
   * Called on pointerdown anywhere on the play canvas or Space/Enter keypress.
   */
  public triggerCapture(): void {
    if (this.phase !== 'PLAYING') return;

    // 1. Boss Encounter active in the center!
    if (this.activeBoss) {
      this.handleBossTap();
      return;
    }

    // 2. Regular fish target active
    if (!this.activeFish) return;

    const currentFish = this.activeFish;
    const spec = currentFish.spec;
    const A = this.indicatorAngle;
    const P = spec.angle;
    const diffDeg = getAngularDistanceDeg(A, P);
    const grade = classifyAngleDiff(diffDeg);
    const reactionMs = Math.max(0, Math.round(this.elapsedMs - currentFish.spawnElapsedMs));

    const hitPos = this.getPointOnRing(P);
    const indPos = this.getPointOnRing(A);
    const { cx, cy, radius } = this.getArenaGeometry();

    this.opportunities++;
    this.events.push({
      type: 'capture',
      fishIndex: spec.index,
      elapsedMs: Math.round(this.elapsedMs),
      indicatorAngle: A,
      fishAngle: P,
      reactionMs,
    });

    this.lastGrade = grade;
    this.lastGradeSeq++;

    let spawnedBoss = false;

    if (grade === 'PERFECTO') {
      this.catches++;
      this.fishSinceLastBoss++;
      this.perfects++;
      this.consecutivePerfects++;
      if (this.consecutivePerfects > this.maxCombo) {
        this.maxCombo = this.consecutivePerfects;
      }
      const { points, multiplier } = computeShotPoints('PERFECTO', this.consecutivePerfects);
      this.score += points;
      this.totalCaptureTimeMs += reactionMs;

      soundEngine.playHit('PERFECTO', this.consecutivePerfects);
      this.spawnBurst(hitPos.x, hitPos.y, '#fde047', 22, 200);
      this.spawnBurst(hitPos.x, hitPos.y, '#e0f2fe', 10, 150);
      this.shockwaves.push({
        x: hitPos.x,
        y: hitPos.y,
        radius: 12,
        maxRadius: 88,
        life: 0,
        maxLife: 0.4,
        color: '#fde047',
        lineWidth: 4.5,
      });
      this.shockwaves.push({
        x: cx,
        y: cy,
        radius: radius - 4,
        maxRadius: radius + 24,
        life: 0,
        maxLife: 0.32,
        color: 'rgba(253, 224, 71, 0.7)',
        lineWidth: 3,
      });
      this.floatingTexts.push({
        x: hitPos.x,
        y: hitPos.y - 18,
        vy: -60,
        text: '¡PERFECTO!',
        subText: multiplier > 1 ? `+${points} (x${multiplier})` : `+${points}`,
        color: '#fef08a',
        life: 0,
        maxLife: 0.85,
        scale: 1.22,
      });
      this.shakeTimer = 0.12;
      this.shakeIntensity = 4.5;
      this.flashAlpha = 0.16;
      this.flashColor = '#fde047';
    } else if (grade === 'EXCELENTE') {
      this.catches++;
      this.fishSinceLastBoss++;
      this.excellents++;
      this.consecutivePerfects = 0;
      const { points } = computeShotPoints('EXCELENTE', 0);
      this.score += points;
      this.totalCaptureTimeMs += reactionMs;

      soundEngine.playHit('EXCELENTE', 0);
      this.spawnBurst(hitPos.x, hitPos.y, '#67e8f9', 14, 170);
      this.shockwaves.push({
        x: hitPos.x,
        y: hitPos.y,
        radius: 10,
        maxRadius: 64,
        life: 0,
        maxLife: 0.32,
        color: '#67e8f9',
        lineWidth: 3.5,
      });
      this.floatingTexts.push({
        x: hitPos.x,
        y: hitPos.y - 16,
        vy: -52,
        text: 'EXCELENTE',
        subText: `+${points}`,
        color: '#a5f3fc',
        life: 0,
        maxLife: 0.74,
        scale: 1.06,
      });
      this.shakeTimer = 0.08;
      this.shakeIntensity = 2.6;
    } else if (grade === 'BUENO') {
      this.catches++;
      this.fishSinceLastBoss++;
      this.goods++;
      this.consecutivePerfects = 0;
      const { points } = computeShotPoints('BUENO', 0);
      this.score += points;
      this.totalCaptureTimeMs += reactionMs;

      soundEngine.playHit('BUENO', 0);
      this.spawnBurst(hitPos.x, hitPos.y, '#86efac', 12, 130);
      this.shockwaves.push({
        x: hitPos.x,
        y: hitPos.y,
        radius: 8,
        maxRadius: 50,
        life: 0,
        maxLife: 0.28,
        color: '#86efac',
        lineWidth: 2.5,
      });
      this.floatingTexts.push({
        x: hitPos.x,
        y: hitPos.y - 14,
        vy: -46,
        text: 'BUENO',
        subText: `+${points}`,
        color: '#bbf7d0',
        life: 0,
        maxLife: 0.68,
        scale: 0.98,
      });
    } else {
      // Active miss tap -> lose 1 life (unless devInfiniteLives in practice).
      // Total catches & boss order progress are preserved!
      this.misses++;
      this.consecutivePerfects = 0;
      if (!this.devInfiniteLives) {
        this.lives = Math.max(0, this.lives - 1);
        this.lostLifeSeq++;
      }
      soundEngine.playHit('FALLIDO', 0);
      soundEngine.playLifeLost();
      this.spawnBurst(indPos.x, indPos.y, '#f87171', 14, 150);
      this.shockwaves.push({
        x: indPos.x,
        y: indPos.y,
        radius: 8,
        maxRadius: 54,
        life: 0,
        maxLife: 0.32,
        color: '#f87171',
        lineWidth: 3,
      });
      this.floatingTexts.push({
        x: indPos.x,
        y: indPos.y - 16,
        vy: -44,
        text: 'FALLO',
        subText: `${Math.round(diffDeg)}°`,
        color: '#fca5a5',
        life: 0,
        maxLife: 0.72,
        scale: 1.04,
      });
      this.shakeTimer = 0.22;
      this.shakeIntensity = 7;
      this.flashAlpha = 0.2;
      this.flashColor = '#ef4444';
    }

    this.activeFish = null;
    if (!this.devInfiniteLives && this.lives <= 0) {
      this.handleOutOfLives();
      return;
    }

    // Trigger next ordered Boss: 8 common fish for Pez Grande, then strictly 3 common fish between each boss!
    if (grade !== 'FALLIDO') {
      const nextBoss = getBossForProgress(this.bossStage, this.fishSinceLastBoss);
      if (nextBoss) {
        this.spawnBoss(nextBoss);
        spawnedBoss = true;
      }
    }

    if (!spawnedBoss) {
      const nextSpec = this.sequence[this.nextFishCursor];
      this.waitSpawnMs = nextSpec ? Math.min(320, nextSpec.spawnDelayMs) : 280;
    }
    this.pushHud(true);
  }

  private handleBossTap(): void {
    const boss = this.activeBoss;
    if (!boss) return;

    const A = this.indicatorAngle;
    const T = boss.targetAngle;
    const diffDeg = getAngularDistanceDeg(A, T);
    const hitPos = this.getPointOnRing(T);
    const indPos = this.getPointOnRing(A);
    const { cx, cy } = this.getArenaGeometry();
    const reactionMs = Math.max(0, Math.round(this.elapsedMs - boss.lastHitElapsedMs));

    if (diffDeg <= boss.config.hitWindowDeg) {
      // SUCCESSFUL BOSS HIT — NEVER loses a life!
      boss.hitsDone++;
      boss.hitFlash = 1;
      boss.lastHitElapsedMs = this.elapsedMs;
      this.score += 50;

      this.events.push({
        type: 'boss_hit',
        fishIndex: this.nextFishCursor,
        elapsedMs: Math.round(this.elapsedMs),
        indicatorAngle: A,
        fishAngle: T,
        bossType: boss.config.type,
        reactionMs,
      });

      this.spawnBurst(hitPos.x, hitPos.y, '#fde047', 16, 175);
      this.spawnBurst(cx, cy, '#e0f2fe', 14, 190);
      this.shockwaves.push({
        x: cx,
        y: cy,
        radius: 18,
        maxRadius: 96,
        life: 0,
        maxLife: 0.36,
        color: '#fb9236',
        lineWidth: 4,
      });
      this.shakeTimer = 0.14;
      this.shakeIntensity = 5.5;

      if (boss.hitsDone >= boss.config.requiredHits) {
        // BOSS CAPTURED! Launch trawler fishing net animation!
        this.score += boss.config.bonusPoints;
        soundEngine.playBossCaptured(boss.config.type);

        // Launch net from top-right orange trawler for dramatic visual framing
        this.netCaptureAnim = {
          type: boss.config.type,
          progress: 0,
          durationSec: 1.25,
          shipX: this.viewWidth * 0.9,
          shipY: this.viewHeight * 0.18,
        };

        this.spawnBurst(cx, cy, '#fde047', 30, 260);
        this.spawnBurst(cx, cy, '#ffffff', 18, 220);
        this.floatingTexts.push({
          x: cx,
          y: cy - 22,
          vy: -48,
          text: `¡${boss.config.label.toUpperCase()} CAPTURADO!`,
          subText: `+${boss.config.bonusPoints} pts`,
          color: '#fde047',
          life: 0,
          maxLife: 1.25,
          scale: 1.2,
        });
        this.flashAlpha = 0.24;
        this.flashColor = '#fde047';

        this.bossStage++;
        this.fishSinceLastBoss = 0; // Enforce 3 fresh common fish before the next boss!
        if (boss.config.type === 'shark') {
          this.capturedSharkInMatch = true;
          this.sharkAchievementSeq++;
          soundEngine.playSharkAchievementSong();
          this.spawnBurst(cx, cy, '#facc15', 42, 310);
          this.spawnBurst(cx, cy, '#38bdf8', 24, 260);
        }
        this.activeBoss = null;
        this.waitSpawnMs = boss.config.type === 'shark' ? 1400 : 820;
      } else {
        soundEngine.playBossHit(boss.hitsDone, boss.config.requiredHits, boss.config.type);
        this.floatingTexts.push({
          x: cx,
          y: cy - 24,
          vy: -42,
          text: `${boss.hitsDone}/${boss.config.requiredHits}`,
          subText: '+50',
          color: '#fed7aa',
          life: 0,
          maxLife: 0.72,
          scale: 1.22,
        });
        boss.targetAngle = this.getNextBossTargetAngle(T);
      }
      this.pushHud(true);
    } else {
      // MISSED ONCE DURING BOSS -> Boss escapes, lose 1 life, return to regular fish!
      this.events.push({
        type: 'boss_miss',
        fishIndex: this.nextFishCursor,
        elapsedMs: Math.round(this.elapsedMs),
        indicatorAngle: A,
        fishAngle: T,
        bossType: boss.config.type,
        reactionMs,
      });

      this.escapingBossAnim = {
        type: boss.config.type,
        progress: 0,
      };
      this.activeBoss = null;

      this.misses++;
      this.opportunities++;
      this.consecutivePerfects = 0;
      // Do NOT reset catches or bossStage — the same boss returns on the next fish catch!
      if (!this.devInfiniteLives) {
        this.lives = Math.max(0, this.lives - 1);
        this.lostLifeSeq++;
      }
      this.lastGrade = 'FALLIDO';
      this.lastGradeSeq++;

      soundEngine.playBossEscaped();
      this.spawnBurst(indPos.x, indPos.y, '#f87171', 16, 165);
      this.floatingTexts.push({
        x: cx,
        y: cy - 18,
        vy: -36,
        text: '¡SE ESCAPÓ EL JEFE!',
        subText: this.devInfiniteLives ? 'Vidas ∞' : '-1 vida',
        color: '#fca5a5',
        life: 0,
        maxLife: 1.0,
        scale: 1.15,
      });
      this.shakeTimer = 0.28;
      this.shakeIntensity = 8;
      this.flashAlpha = 0.24;
      this.flashColor = '#ef4444';

      if (!this.devInfiniteLives && this.lives <= 0) {
        this.handleOutOfLives();
        return;
      }

      this.waitSpawnMs = 460;
      this.pushHud(true);
    }
  }

  /**
   * Regular fish escaped / timed out:
   * Per user request: does NOT cost a life! Only active missed taps lose a life.
   */
  private handleFishTimeout(): void {
    if (!this.activeFish) return;
    const spec = this.activeFish.spec;
    const pos = this.getPointOnRing(spec.angle);

    this.opportunities++;
    this.consecutivePerfects = 0;
    // IMPORTANT: escaping fish does NOT lose a life and does NOT reset boss progress!

    this.events.push({
      type: 'timeout',
      fishIndex: spec.index,
      elapsedMs: Math.round(this.elapsedMs),
      indicatorAngle: this.indicatorAngle,
      fishAngle: spec.angle,
      reactionMs: this.activeFish.lifetimeMs,
    });

    this.spawnBurst(pos.x, pos.y, '#bae6fd', 10, 85);
    this.floatingTexts.push({
      x: pos.x,
      y: pos.y - 16,
      vy: -34,
      text: 'SE FUE',
      color: '#e0f2fe',
      life: 0,
      maxLife: 0.65,
      scale: 0.92,
    });

    this.activeFish = null;
    const nextSpec = this.sequence[this.nextFishCursor];
    this.waitSpawnMs = nextSpec ? Math.min(340, nextSpec.spawnDelayMs) : 280;
    this.pushHud(true);
  }

  private handleOutOfLives(): void {
    if (!this.usedExtraLife) {
      // Pause match cleanly so player can unlock a 4th life via WhatsApp share!
      this.phase = 'REVIVE_OFFER';
      this.activeFish = null;
      this.activeBoss = null;
      this.waitSpawnMs = 0;
      this.pushHud(true);
      return;
    }
    this.finishMatch();
  }

  public grantExtraLife(): void {
    if (this.phase !== 'REVIVE_OFFER' || this.usedExtraLife) return;
    soundEngine.unlock();
    this.usedExtraLife = true;
    this.lives = 1;
    this.activeFish = null;
    this.activeBoss = null;
    this.waitSpawnMs = 0;
    this.phase = 'REVIVE_COUNTDOWN';
    this.countdownMs = 2000;
    this.lastCountdownShown = 3;
    soundEngine.playExtraLife();
    this.pushHud(true);
  }

  public declineExtraLife(): void {
    if (this.phase === 'REVIVE_OFFER') {
      this.finishMatch();
    }
  }

  public stopAndExit(): void {
    this.finishMatch();
  }

  private spawnNextFish(): void {
    if (this.activeFish || this.activeBoss || this.phase !== 'PLAYING') return;
    if (this.nextFishCursor >= this.sequence.length) {
      // Replenish sequence seamlessly during infinite dev practice
      if (this.devInfiniteLives) {
        this.sequence = generateFishSequence(`practice-loop-${Date.now()}`, 200);
        this.nextFishCursor = 0;
      } else {
        return;
      }
    }
    const spec = this.sequence[this.nextFishCursor];
    if (!spec) return;
    this.nextFishCursor++;
    this.activeFish = {
      spec,
      spawnElapsedMs: this.elapsedMs,
      lifetimeMs: getFishLifetimeMs(this.elapsedMs),
    };
  }

  private finishMatch(): void {
    this.phase = 'ENDED';
    this.activeFish = null;
    this.activeBoss = null;
    this.waitSpawnMs = 0;

    const finalDuration =
      this.lives <= 0 ? Math.min(GAME_DURATION_MS, Math.round(this.elapsedMs)) : GAME_DURATION_MS;

    soundEngine.playMatchEnd(this.lives > 0);

    const stats: MatchStats = {
      score: this.score,
      catches: this.catches,
      perfects: this.perfects,
      excellents: this.excellents,
      goods: this.goods,
      misses: this.misses,
      opportunities: this.opportunities,
      livesLeft: this.lives,
      maxCombo: this.maxCombo,
      accuracyPct: calculateAccuracyPct(this.catches, this.opportunities),
      durationMs: finalDuration,
      totalCaptureTimeMs: this.totalCaptureTimeMs,
    };

    this.pushHud(true);
    this.callbacks.onMatchEnd({
      mode: this.mode,
      stats,
      events: [...this.events],
      capturedShark: this.capturedSharkInMatch,
      extraLifeUsed: this.usedExtraLife,
    });
  }

  private update(dtMs: number, nowPerf: number): void {
    const dtSec = dtMs / 1000;
    this.ambientTimeSec += dtSec;

    if (this.phase === 'IDLE') {
      this.indicatorAngle = normalizeAngle(this.indicatorAngle + 42 * dtSec);
      this.recordTrail(this.indicatorAngle, 8);
    } else if (this.phase === 'COUNTDOWN' || this.phase === 'REVIVE_COUNTDOWN') {
      this.countdownMs -= dtMs;
      const shown = Math.max(1, Math.ceil(this.countdownMs / 1000));
      if (this.countdownMs <= 0) {
        this.phase = 'PLAYING';
        this.lastCountdownShown = 0;
        soundEngine.playCountdown(0);
        this.spawnNextFish();
        this.pushHud(true);
      } else if (shown !== this.lastCountdownShown) {
        this.lastCountdownShown = shown;
        soundEngine.playCountdown(shown);
        this.pushHud(true);
      }
    } else if (this.phase === 'REVIVE_OFFER') {
      // Frozen calmly while waiting for WhatsApp share confirmation
    } else if (this.phase === 'PLAYING') {
      this.elapsedMs += dtMs;

      const speed = getIndicatorSpeedDegPerSec(this.elapsedMs);
      this.indicatorAngle = normalizeAngle(this.indicatorAngle + speed * dtSec);
      this.recordTrail(this.indicatorAngle, 14);

      if (!this.devInfiniteLives && this.elapsedMs >= GAME_DURATION_MS) {
        this.elapsedMs = GAME_DURATION_MS;
        this.finishMatch();
        return;
      }

      if (this.activeBoss) {
        if (this.activeBoss.hitFlash > 0) {
          this.activeBoss.hitFlash = Math.max(0, this.activeBoss.hitFlash - dtSec * 3.8);
        }
      } else if (this.activeFish) {
        const ageMs = this.elapsedMs - this.activeFish.spawnElapsedMs;
        if (ageMs >= this.activeFish.lifetimeMs) {
          this.handleFishTimeout();
        }
      } else {
        this.waitSpawnMs -= dtMs;
        if (this.waitSpawnMs <= 0) {
          this.spawnNextFish();
        }
      }

      const roundedTenths = Math.ceil((GAME_DURATION_MS - this.elapsedMs) / 100);
      if (roundedTenths !== this.lastRoundedTimerTenths && nowPerf - this.lastHudPushMs >= 55) {
        this.lastRoundedTimerTenths = roundedTenths;
        this.pushHud(false, nowPerf);
      }
    }

    // Update trawler net capture animation
    if (this.netCaptureAnim) {
      this.netCaptureAnim.progress += dtSec / this.netCaptureAnim.durationSec;
      if (this.netCaptureAnim.progress >= 1) {
        this.netCaptureAnim = null;
      }
    }

    // Update escaping boss dive animation
    if (this.escapingBossAnim) {
      this.escapingBossAnim.progress += dtSec / 0.55;
      if (this.escapingBossAnim.progress >= 1) {
        this.escapingBossAnim = null;
      }
    }

    // Update particles
    for (let i = this.particles.length - 1; i >= 0; i--) {
      const p = this.particles[i];
      p.life += dtSec;
      if (p.life >= p.maxLife) {
        this.particles.splice(i, 1);
        continue;
      }
      p.x += p.vx * dtSec;
      p.y += p.vy * dtSec;
      p.vx *= 0.94;
      p.vy *= 0.94;
    }

    // Update shockwaves
    for (let i = this.shockwaves.length - 1; i >= 0; i--) {
      const s = this.shockwaves[i];
      s.life += dtSec;
      if (s.life >= s.maxLife) {
        this.shockwaves.splice(i, 1);
        continue;
      }
      const t = s.life / s.maxLife;
      const easeOut = 1 - (1 - t) ** 3;
      s.radius = s.maxRadius * easeOut;
    }

    // Update floating callouts
    for (let i = this.floatingTexts.length - 1; i >= 0; i--) {
      const ft = this.floatingTexts[i];
      ft.life += dtSec;
      if (ft.life >= ft.maxLife) {
        this.floatingTexts.splice(i, 1);
        continue;
      }
      ft.y += ft.vy * dtSec;
      ft.vy *= 0.93;
    }

    if (this.shakeTimer > 0) {
      this.shakeTimer = Math.max(0, this.shakeTimer - dtSec);
    }
    if (this.flashAlpha > 0) {
      this.flashAlpha = Math.max(0, this.flashAlpha - dtSec * 1.15);
    }
  }

  private recordTrail(angle: number, maxLen: number): void {
    this.trailAngles.unshift(angle);
    if (this.trailAngles.length > maxLen) {
      this.trailAngles.length = maxLen;
    }
  }

  private spawnBurst(x: number, y: number, color: string, count: number, maxSpeed: number): void {
    for (let i = 0; i < count; i++) {
      const a = Math.random() * Math.PI * 2;
      const speed = maxSpeed * (0.28 + Math.random() * 0.72);
      this.particles.push({
        x,
        y,
        vx: Math.cos(a) * speed,
        vy: Math.sin(a) * speed,
        life: 0,
        maxLife: 0.32 + Math.random() * 0.28,
        size: 2.5 + Math.random() * 3.8,
        color,
      });
    }
  }

  private pushHud(force: boolean, nowPerf = performance.now()): void {
    if (!force && nowPerf - this.lastHudPushMs < 50) return;
    this.lastHudPushMs = nowPerf;
    const nextBoss = getNextBossByStage(this.bossStage);
    this.callbacks.onHudUpdate({
      phase: this.phase,
      mode: this.mode,
      devInfiniteLives: this.devInfiniteLives,
      countdownValue:
        this.phase === 'COUNTDOWN' || this.phase === 'REVIVE_COUNTDOWN'
          ? Math.max(1, Math.ceil(this.countdownMs / 1000))
          : 0,
      remainingMs: this.devInfiniteLives
        ? GAME_DURATION_MS
        : Math.max(0, GAME_DURATION_MS - this.elapsedMs),
      score: this.score,
      lives: this.lives,
      extraLifeActive: this.usedExtraLife && this.lives > 0,
      combo: this.consecutivePerfects,
      multiplier: getComboMultiplier(this.consecutivePerfects),
      catches: this.catches,
      fishSinceLastBoss: this.fishSinceLastBoss,
      bossStage: this.bossStage,
      nextBossLabel: nextBoss?.label ?? null,
      nextBossTarget: nextBoss?.fishNeededAfterPrev ?? null,
      activeBoss: this.activeBoss
        ? {
            type: this.activeBoss.config.type,
            label: this.activeBoss.config.label,
            hitsDone: this.activeBoss.hitsDone,
            requiredHits: this.activeBoss.config.requiredHits,
          }
        : null,
      lastGrade: this.lastGrade,
      lastGradeSeq: this.lastGradeSeq,
      lostLifeSeq: this.lostLifeSeq,
      sharkAchievementSeq: this.sharkAchievementSeq,
    });
  }

  private render(): void {
    const ctx = this.ctx;
    const w = this.viewWidth;
    const h = this.viewHeight;

    ctx.save();
    if (this.shakeTimer > 0) {
      const mag = this.shakeIntensity * Math.min(1, this.shakeTimer / 0.28);
      ctx.translate((Math.random() - 0.5) * mag * 2, (Math.random() - 0.5) * mag * 2);
    }

    // 1. Live animated Voronoi caustic turquoise ocean
    this.water.draw(ctx, w, h, this.ambientTimeSec);

    // 2. Strictly top-down orange trawlers around the vertical perimeter
    this.fleet.draw(ctx, w, h, this.ambientTimeSec);

    // 3. Central fishing ring
    const { cx, cy, radius } = this.getArenaGeometry();
    this.drawFishingRing(ctx, cx, cy, radius);

    // 4. Center 3D Boss creature (active encounter)
    if (this.activeBoss && this.phase === 'PLAYING') {
      const entry = Math.min(1, (this.elapsedMs - this.activeBoss.spawnElapsedMs) / 680);
      drawBossCreature(ctx, {
        type: this.activeBoss.config.type,
        cx,
        cy,
        radius,
        timeSec: this.ambientTimeSec,
        entryProgress: entry,
        hitFlash: this.activeBoss.hitFlash,
        hitsDone: this.activeBoss.hitsDone,
        requiredHits: this.activeBoss.config.requiredHits,
      });

      // Draw glowing boss hit arc target on the ring perimeter!
      this.drawBossTargetArc(
        ctx,
        cx,
        cy,
        radius,
        this.activeBoss.targetAngle,
        this.activeBoss.config.hitWindowDeg,
      );
    } else if (this.escapingBossAnim) {
      const k = this.escapingBossAnim.progress;
      const sinkY = k * k * radius * 0.42;
      drawBossCreature(ctx, {
        type: this.escapingBossAnim.type,
        cx,
        cy: cy + sinkY,
        radius,
        timeSec: this.ambientTimeSec,
        entryProgress: 1,
        hitFlash: 0,
        hitsDone: 0,
        requiredHits: 1,
        scaleOverride: Math.max(0.55, 1 - k * 0.45),
        alphaOverride: Math.max(0, 1 - k * 1.15),
      });
    }

    // 5. Active regular swimming fish on ring
    if (this.activeFish && !this.activeBoss && this.phase === 'PLAYING') {
      const spec = this.activeFish.spec;
      const ageMs = this.elapsedMs - this.activeFish.spawnElapsedMs;
      const lifeRatio = Math.max(0, 1 - ageMs / this.activeFish.lifetimeMs);
      const entryProgress = Math.min(1, ageMs / 240);
      const pos = this.getPointOnRing(spec.angle);
      const tangentRad = (spec.angle * Math.PI) / 180;
      drawTargetFish(
        ctx,
        pos.x,
        pos.y,
        tangentRad,
        spec.species,
        spec.sizeScale,
        lifeRatio,
        entryProgress,
        this.ambientTimeSec,
      );
    }

    // 6. Rotating glowing yellow indicator + motion trail
    this.drawIndicator(ctx, cx, cy, radius);

    // 7. Animated fishing net launched by orange trawler on boss capture!
    if (this.netCaptureAnim) {
      drawNetCaptureAnimation(
        ctx,
        this.netCaptureAnim.type,
        cx,
        cy,
        radius,
        this.netCaptureAnim.shipX,
        this.netCaptureAnim.shipY,
        this.netCaptureAnim.progress,
        this.ambientTimeSec,
      );
    }

    // 8. Shockwaves
    for (const s of this.shockwaves) {
      const alpha = Math.max(0, 1 - s.life / s.maxLife);
      ctx.save();
      ctx.strokeStyle = s.color;
      ctx.globalAlpha = alpha;
      ctx.lineWidth = s.lineWidth * alpha;
      ctx.beginPath();
      ctx.arc(s.x, s.y, s.radius, 0, Math.PI * 2);
      ctx.stroke();
      ctx.restore();
    }

    // 9. Particles
    for (const p of this.particles) {
      const alpha = Math.max(0, 1 - p.life / p.maxLife);
      ctx.save();
      ctx.fillStyle = p.color;
      ctx.globalAlpha = alpha;
      ctx.beginPath();
      ctx.arc(p.x, p.y, p.size * alpha, 0, Math.PI * 2);
      ctx.fill();
      ctx.restore();
    }

    // 10. Floating precision callouts
    for (const ft of this.floatingTexts) {
      const t = ft.life / ft.maxLife;
      const alpha = t < 0.7 ? 1 : Math.max(0, (1 - t) / 0.3);
      const pop = t < 0.14 ? 0.75 + (t / 0.14) * 0.35 : 1.0;
      ctx.save();
      ctx.globalAlpha = alpha;
      ctx.translate(ft.x, ft.y);
      ctx.scale(ft.scale * pop, ft.scale * pop);
      ctx.textAlign = 'center';
      ctx.textBaseline = 'middle';
      ctx.font = '800 22px "Barlow Condensed", sans-serif';
      ctx.lineWidth = 4;
      ctx.strokeStyle = 'rgba(4, 24, 34, 0.88)';
      ctx.strokeText(ft.text, 0, 0);
      ctx.fillStyle = ft.color;
      ctx.fillText(ft.text, 0, 0);
      if (ft.subText) {
        ctx.font = '700 15px "Barlow Condensed", sans-serif';
        ctx.strokeText(ft.subText, 0, 18);
        ctx.fillStyle = '#ffffff';
        ctx.fillText(ft.subText, 0, 18);
      }
      ctx.restore();
    }

    // 11. Subtle full-screen impact tint flash
    if (this.flashAlpha > 0) {
      ctx.save();
      ctx.fillStyle = this.flashColor;
      ctx.globalAlpha = this.flashAlpha;
      ctx.fillRect(0, 0, w, h);
      ctx.restore();
    }

    ctx.restore();
  }

  private drawBossTargetArc(
    ctx: CanvasRenderingContext2D,
    cx: number,
    cy: number,
    radius: number,
    centerAngleDeg: number,
    halfWindowDeg: number,
  ): void {
    const startRad = ((centerAngleDeg - halfWindowDeg - 90) * Math.PI) / 180;
    const endRad = ((centerAngleDeg + halfWindowDeg - 90) * Math.PI) / 180;
    const pulse = 0.85 + Math.sin(this.ambientTimeSec * 9) * 0.15;

    ctx.save();
    // Glowing orange outer halo arc
    ctx.strokeStyle = `rgba(251, 146, 60, ${0.42 * pulse})`;
    ctx.lineWidth = 22;
    ctx.lineCap = 'round';
    ctx.beginPath();
    ctx.arc(cx, cy, radius, startRad, endRad);
    ctx.stroke();

    // Crisp bright gold target band
    ctx.strokeStyle = '#fb9236';
    ctx.lineWidth = 10;
    ctx.beginPath();
    ctx.arc(cx, cy, radius, startRad, endRad);
    ctx.stroke();

    // Crisp white inner centerline highlight
    ctx.strokeStyle = '#fef9c3';
    ctx.lineWidth = 3.5;
    ctx.beginPath();
    ctx.arc(cx, cy, radius, startRad, endRad);
    ctx.stroke();

    // Target bullseye buoy at center of arc
    const buoy = this.getPointOnRing(centerAngleDeg, radius);
    ctx.fillStyle = '#ea580c';
    ctx.strokeStyle = '#ffffff';
    ctx.lineWidth = 2.5;
    ctx.beginPath();
    ctx.arc(buoy.x, buoy.y, 11 * pulse, 0, Math.PI * 2);
    ctx.fill();
    ctx.stroke();
    ctx.fillStyle = '#fef08a';
    ctx.beginPath();
    ctx.arc(buoy.x, buoy.y, 4.2, 0, Math.PI * 2);
    ctx.fill();
    ctx.restore();
  }

  private drawFishingRing(
    ctx: CanvasRenderingContext2D,
    cx: number,
    cy: number,
    radius: number,
  ): void {
    const isIdle = this.phase === 'IDLE';
    const ringAlpha = isIdle ? 0.45 : 1;

    ctx.save();
    ctx.globalAlpha = ringAlpha;

    const innerGrad = ctx.createRadialGradient(cx, cy, radius * 0.2, cx, cy, radius);
    innerGrad.addColorStop(0, 'rgba(6, 38, 52, 0.04)');
    innerGrad.addColorStop(0.82, 'rgba(6, 38, 52, 0.14)');
    innerGrad.addColorStop(1, 'rgba(186, 238, 250, 0.16)');
    ctx.fillStyle = innerGrad;
    ctx.beginPath();
    ctx.arc(cx, cy, radius, 0, Math.PI * 2);
    ctx.fill();

    ctx.strokeStyle = this.activeBoss
      ? 'rgba(251, 146, 60, 0.36)'
      : 'rgba(148, 232, 245, 0.22)';
    ctx.lineWidth = 14;
    ctx.beginPath();
    ctx.arc(cx, cy, radius, 0, Math.PI * 2);
    ctx.stroke();

    ctx.strokeStyle = 'rgba(4, 26, 38, 0.45)';
    ctx.lineWidth = 8;
    ctx.beginPath();
    ctx.arc(cx, cy, radius, 0, Math.PI * 2);
    ctx.stroke();

    ctx.strokeStyle = this.activeBoss
      ? 'rgba(254, 215, 170, 0.85)'
      : 'rgba(224, 249, 255, 0.72)';
    ctx.lineWidth = 2.6;
    ctx.beginPath();
    ctx.arc(cx, cy, radius, 0, Math.PI * 2);
    ctx.stroke();

    ctx.strokeStyle = 'rgba(224, 249, 255, 0.42)';
    ctx.lineWidth = 2;
    for (let deg = 0; deg < 360; deg += 30) {
      const major = deg % 90 === 0;
      const rad = ((deg - 90) * Math.PI) / 180;
      const rIn = radius - (major ? 10 : 5);
      const rOut = radius + (major ? 10 : 5);
      ctx.beginPath();
      ctx.moveTo(cx + Math.cos(rad) * rIn, cy + Math.sin(rad) * rIn);
      ctx.lineTo(cx + Math.cos(rad) * rOut, cy + Math.sin(rad) * rOut);
      ctx.stroke();
    }

    ctx.restore();
  }

  private drawIndicator(
    ctx: CanvasRenderingContext2D,
    _cx: number,
    _cy: number,
    radius: number,
  ): void {
    const isIdle = this.phase === 'IDLE';
    ctx.save();
    ctx.globalAlpha = isIdle ? 0.55 : 1;

    if (this.trailAngles.length > 1) {
      for (let i = 1; i < this.trailAngles.length; i++) {
        const prev = this.trailAngles[i - 1];
        const curr = this.trailAngles[i];
        const diff = getAngularDistanceDeg(prev, curr);
        if (diff > 60) continue;
        const t = 1 - i / this.trailAngles.length;
        const p1 = this.getPointOnRing(prev, radius);
        const p2 = this.getPointOnRing(curr, radius);
        ctx.strokeStyle = `rgba(253, 224, 71, ${t * 0.65})`;
        ctx.lineWidth = 3 + t * 6;
        ctx.lineCap = 'round';
        ctx.beginPath();
        ctx.moveTo(p1.x, p1.y);
        ctx.lineTo(p2.x, p2.y);
        ctx.stroke();
      }
    }

    const pos = this.getPointOnRing(this.indicatorAngle, radius);
    const innerPos = this.getPointOnRing(this.indicatorAngle, radius * (this.activeBoss ? 0.8 : 0.56));
    if (this.phase === 'PLAYING' || this.phase === 'COUNTDOWN') {
      ctx.strokeStyle = 'rgba(254, 240, 138, 0.36)';
      ctx.lineWidth = 2;
      ctx.beginPath();
      ctx.moveTo(innerPos.x, innerPos.y);
      ctx.lineTo(pos.x, pos.y);
      ctx.stroke();
    }

    const glowGrad = ctx.createRadialGradient(pos.x, pos.y, 2, pos.x, pos.y, 28);
    glowGrad.addColorStop(0, 'rgba(254, 249, 195, 0.95)');
    glowGrad.addColorStop(0.38, 'rgba(250, 204, 21, 0.72)');
    glowGrad.addColorStop(1, 'rgba(250, 204, 21, 0)');
    ctx.fillStyle = glowGrad;
    ctx.beginPath();
    ctx.arc(pos.x, pos.y, 28, 0, Math.PI * 2);
    ctx.fill();

    ctx.save();
    ctx.translate(pos.x, pos.y);
    ctx.rotate(((this.indicatorAngle - 90) * Math.PI) / 180);
    ctx.fillStyle = '#fde047';
    ctx.strokeStyle = '#ffffff';
    ctx.lineWidth = 2.2;
    ctx.beginPath();
    ctx.roundRect(-16, -6, 32, 12, 6);
    ctx.fill();
    ctx.stroke();

    ctx.fillStyle = '#713f12';
    ctx.beginPath();
    ctx.arc(0, 0, 2.4, 0, Math.PI * 2);
    ctx.fill();
    ctx.restore();

    ctx.restore();
  }
}
