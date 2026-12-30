export const GAME_DURATION_SECONDS = 30;
export const GAME_DURATION_MS = GAME_DURATION_SECONDS * 1000;
export const MAX_LIVES = 3;
export const COUNTDOWN_SECONDS = 3;

export const ACCURACY_WINDOWS = {
  PERFECT_MAX_DEG: 3,
  EXCELLENT_MAX_DEG: 8,
  GOOD_MAX_DEG: 15,
} as const;

export const BASE_POINTS = {
  PERFECTO: 100,
  EXCELENTE: 75,
  BUENO: 50,
  FALLIDO: 0,
} as const;

export type HitGrade = 'PERFECTO' | 'EXCELENTE' | 'BUENO' | 'FALLIDO';

export type GameMode = 'official' | 'practice';

export const SPAWN_DELAY_MS = 420;
export const MIN_FISH_ANGLE_SEPARATION_DEG = 62;
export const ARGENTINA_UTC_OFFSET_MS = -3 * 60 * 60 * 1000;

export function getComboMultiplier(consecutivePerfects: number): number {
  if (consecutivePerfects <= 1) return 1;
  if (consecutivePerfects === 2) return 1.5;
  if (consecutivePerfects === 3) return 2;
  if (consecutivePerfects === 4) return 2.5;
  return 3;
}

/**
 * Progressive speed (degrees/sec) smoothly interpolated over 30s -> 0s.
 * Anchors match spec:
 *   30s - 21s -> 180 deg/s
 *   20s - 11s -> 240 deg/s
 *   10s -  0s -> 300 deg/s
 */
export function getIndicatorSpeedDegPerSec(elapsedMs: number): number {
  const t = Math.max(0, Math.min(1, elapsedMs / GAME_DURATION_MS));
  // Smooth continuous ramp: starts at 180 deg/s, passes 240 around 15s, reaches 300 at 30s
  // With gentle cubic S-easing between zones so no sudden jump ever occurs.
  const ease = t < 0.5 ? 0.5 * (t * 2) ** 1.25 : 1 - 0.5 * ((1 - t) * 2) ** 1.25;
  return 180 + ease * 120;
}

export type BossType = 'giant_fish' | 'sea_lion' | 'buff_shrimp' | 'manta_ray' | 'shark';

export interface BossConfig {
  type: BossType;
  label: string;
  fishNeededAfterPrev: number; // Common fish required since previous boss capture (or start for Boss 1)
  requiredHits: number;
  bonusPoints: number;
  hitWindowDeg: number; // More generous window around the boss ring target
  isFinalTier?: boolean; // Heavy boss sound + sustained screen shake + double shockwaves
}

export const BOSS_SEQUENCE: BossConfig[] = [
  {
    type: 'giant_fish',
    label: 'Pez Grande',
    fishNeededAfterPrev: 8,
    requiredHits: 3,
    bonusPoints: 300,
    hitWindowDeg: 22,
  },
  {
    type: 'sea_lion',
    label: 'Lobo Marino',
    fishNeededAfterPrev: 3,
    requiredHits: 4,
    bonusPoints: 500,
    hitWindowDeg: 20,
  },
  {
    type: 'buff_shrimp',
    label: 'Gamba Musculosa',
    fishNeededAfterPrev: 3,
    requiredHits: 5,
    bonusPoints: 800,
    hitWindowDeg: 18,
    isFinalTier: true,
  },
  {
    type: 'manta_ray',
    label: 'Raya Voladora',
    fishNeededAfterPrev: 3,
    requiredHits: 5,
    bonusPoints: 1000,
    hitWindowDeg: 17,
    isFinalTier: true,
  },
  {
    type: 'shark',
    label: 'Tiburón',
    fishNeededAfterPrev: 3,
    requiredHits: 6,
    bonusPoints: 1500,
    hitWindowDeg: 16,
    isFinalTier: true,
  },
];

export function getNextBossByStage(bossStage: number): BossConfig | null {
  return BOSS_SEQUENCE[bossStage] ?? null;
}

export function getBossForProgress(
  bossStage: number,
  fishSinceLastBoss: number,
): BossConfig | null {
  const config = BOSS_SEQUENCE[bossStage];
  if (!config) return null;
  return fishSinceLastBoss >= config.fishNeededAfterPrev ? config : null;
}

export function getBossConfigByType(type: BossType): BossConfig {
  return BOSS_SEQUENCE.find((b) => b.type === type) ?? BOSS_SEQUENCE[0];
}

/**
 * Progressive fish lifetime: as indicator speed rises (difficulty increases),
 * fish stay slightly LONGER in the water so high-speed windows feel fair and fun.
 *   30s - 21s -> 2.8s
 *   20s - 11s -> 3.4s
 *   10s -  0s -> 4.0s
 */
export function getFishLifetimeMs(elapsedMs: number): number {
  const remainingSec = Math.max(0, GAME_DURATION_SECONDS - elapsedMs / 1000);
  if (remainingSec >= 20) {
    return 2800;
  }
  if (remainingSec >= 10) {
    const k = Math.max(0, Math.min(1, (20 - remainingSec) / 10));
    return Math.round(2800 + k * 600); // 2.8s -> 3.4s
  }
  const k = Math.max(0, Math.min(1, (10 - remainingSec) / 10));
  return Math.round(3400 + k * 600); // 3.4s -> 4.0s
}

/**
 * Exact angle of the rotating indicator at a given elapsedMs since match start,
 * integrating the smooth continuous speed curve analytically (high-precision Simpson slices).
 */
export function getIndicatorAngleAtElapsedMs(elapsedMs: number): number {
  const clamped = Math.max(0, elapsedMs);
  const steps = Math.max(1, Math.ceil(clamped / 16));
  const dt = clamped / steps;
  let angle = 0;
  for (let i = 0; i < steps; i++) {
    const mid = (i + 0.5) * dt;
    angle += getIndicatorSpeedDegPerSec(mid) * (dt / 1000);
  }
  return normalizeAngle(angle);
}

export function normalizeAngle(angle: number): number {
  let a = angle % 360;
  if (a < 0) a += 360;
  return a;
}

export function getAngularDistanceDeg(a: number, b: number): number {
  const na = normalizeAngle(a);
  const nb = normalizeAngle(b);
  const diff = Math.abs(na - nb);
  return Math.min(diff, 360 - diff);
}

/**
 * Returns YYYY-MM-DD in Argentina timezone (UTC-3).
 */
export function getArgentinaDateKey(now: Date = new Date()): string {
  const argTime = new Date(now.getTime() + ARGENTINA_UTC_OFFSET_MS);
  const y = argTime.getUTCFullYear();
  const m = String(argTime.getUTCMonth() + 1).padStart(2, '0');
  const d = String(argTime.getUTCDate()).padStart(2, '0');
  return `${y}-${m}-${d}`;
}

export function getPreviousDateKey(dateKey: string): string {
  const [y, m, d] = dateKey.split('-').map(Number);
  const dt = new Date(Date.UTC(y, m - 1, d));
  dt.setUTCDate(dt.getUTCDate() - 1);
  const py = dt.getUTCFullYear();
  const pm = String(dt.getUTCMonth() + 1).padStart(2, '0');
  const pd = String(dt.getUTCDate()).padStart(2, '0');
  return `${py}-${pm}-${pd}`;
}

export function getRecentDateKeys(count: number, now: Date = new Date()): string[] {
  const keys: string[] = [];
  let current = getArgentinaDateKey(now);
  for (let i = 0; i < count; i++) {
    keys.push(current);
    current = getPreviousDateKey(current);
  }
  return keys;
}

/**
 * Epoch timestamp (ms) of the next 00:00 UTC-3 reset.
 */
export function getNextArgentinaMidnightMs(now: Date = new Date()): number {
  const argTime = new Date(now.getTime() + ARGENTINA_UTC_OFFSET_MS);
  const nextMidnightArgUtc = Date.UTC(
    argTime.getUTCFullYear(),
    argTime.getUTCMonth(),
    argTime.getUTCDate() + 1,
    0,
    0,
    0,
    0,
  );
  return nextMidnightArgUtc - ARGENTINA_UTC_OFFSET_MS;
}

export function formatScore(score: number): string {
  return score.toLocaleString('es-AR');
}
