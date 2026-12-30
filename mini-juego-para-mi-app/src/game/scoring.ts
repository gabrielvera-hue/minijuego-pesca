import {
  ACCURACY_WINDOWS,
  BASE_POINTS,
  GAME_DURATION_MS,
  MAX_LIVES,
  getAngularDistanceDeg,
  getBossConfigByType,
  getBossForProgress,
  getComboMultiplier,
  getFishLifetimeMs,
  getIndicatorAngleAtElapsedMs,
  type BossType,
  type HitGrade,
} from './constants.ts';
import { generateFishSequence } from './dailySeed.ts';

export interface MatchEvent {
  type: 'capture' | 'timeout' | 'boss_hit' | 'boss_miss';
  fishIndex: number;
  elapsedMs: number;
  indicatorAngle: number;
  fishAngle: number;
  bossType?: BossType;
  reactionMs?: number;
}

export interface MatchStats {
  score: number;
  catches: number;
  perfects: number;
  excellents: number;
  goods: number;
  misses: number;
  opportunities: number;
  livesLeft: number;
  maxCombo: number;
  accuracyPct: number;
  durationMs: number;
  totalCaptureTimeMs: number;
}

export function classifyAngleDiff(diffDeg: number): HitGrade {
  if (diffDeg <= ACCURACY_WINDOWS.PERFECT_MAX_DEG) return 'PERFECTO';
  if (diffDeg <= ACCURACY_WINDOWS.EXCELLENT_MAX_DEG) return 'EXCELENTE';
  if (diffDeg <= ACCURACY_WINDOWS.GOOD_MAX_DEG) return 'BUENO';
  return 'FALLIDO';
}

export function computeShotPoints(
  grade: HitGrade,
  nextConsecutivePerfects: number,
): { points: number; multiplier: number } {
  if (grade === 'PERFECTO') {
    const multiplier = getComboMultiplier(nextConsecutivePerfects);
    return {
      points: Math.round(BASE_POINTS.PERFECTO * multiplier),
      multiplier,
    };
  }
  return {
    points: BASE_POINTS[grade],
    multiplier: 1,
  };
}

export function calculateAccuracyPct(catches: number, opportunities: number): number {
  if (opportunities <= 0) return 0;
  return Math.round((catches / opportunities) * 1000) / 10;
}

/**
 * Server-authoritative deterministic replay of an official daily match.
 * Updated rules:
 * - Regular fish timeout does NOT lose a life (only active miss taps lose a life).
 * - Total catches trigger 3D center Boss encounters sequentially: 8 common fish for Pez Grande, then 3 common fish between each subsequent boss (misses do not reset progress).
 * - Boss hits never lose a life; missing once during a boss loses 1 life & escapes boss (same boss returns on next catch).
 */
export function verifyAndScoreOfficialMatch(
  challengeDate: string,
  events: unknown,
  extraLifeUsed = false,
): { valid: boolean; reason?: string; stats: MatchStats; sanitizedEvents: MatchEvent[] } {
  const emptyStats: MatchStats = {
    score: 0,
    catches: 0,
    perfects: 0,
    excellents: 0,
    goods: 0,
    misses: 0,
    opportunities: 0,
    livesLeft: MAX_LIVES,
    maxCombo: 0,
    accuracyPct: 0,
    durationMs: 0,
    totalCaptureTimeMs: 0,
  };

  if (!Array.isArray(events)) {
    return { valid: false, reason: 'Formato de eventos inválido', stats: emptyStats, sanitizedEvents: [] };
  }

  if (events.length > 140) {
    return { valid: false, reason: 'Demasiados eventos registrados', stats: emptyStats, sanitizedEvents: [] };
  }

  const sequence = generateFishSequence(challengeDate, 90);
  const sanitizedEvents: MatchEvent[] = [];

  let score = 0;
  let catches = 0;
  let perfects = 0;
  let excellents = 0;
  let goods = 0;
  let misses = 0;
  let opportunities = 0;
  let livesLeft = MAX_LIVES;
  let bonusLifeGranted = false;
  let consecutivePerfects = 0;
  let maxCombo = 0;
  let bossStage = 0;
  let fishSinceLastBoss = 0;
  let lastElapsedMs = -1;
  let totalCaptureTimeMs = 0;
  let fishCursor = 0;

  let activeBoss: {
    type: BossType;
    hitsDone: number;
    requiredHits: number;
    bonusPoints: number;
    hitWindowDeg: number;
  } | null = null;

  for (let i = 0; i < events.length; i++) {
    const raw = events[i] as Record<string, unknown>;
    if (!raw || typeof raw !== 'object') {
      return { valid: false, reason: 'Evento inválido', stats: emptyStats, sanitizedEvents: [] };
    }

    const type = raw.type;
    const elapsedMs = Number(raw.elapsedMs);
    const fishIndex = Number(raw.fishIndex);
    const reactionMs =
      raw.reactionMs !== undefined && Number.isFinite(Number(raw.reactionMs))
        ? Math.max(0, Math.min(5000, Math.round(Number(raw.reactionMs))))
        : undefined;

    if (
      type !== 'capture' &&
      type !== 'timeout' &&
      type !== 'boss_hit' &&
      type !== 'boss_miss'
    ) {
      return { valid: false, reason: 'Tipo de evento no permitido', stats: emptyStats, sanitizedEvents: [] };
    }
    if (!Number.isFinite(elapsedMs) || elapsedMs < 0 || elapsedMs > GAME_DURATION_MS + 1000) {
      return { valid: false, reason: 'Tiempo de evento fuera de rango', stats: emptyStats, sanitizedEvents: [] };
    }
    if (elapsedMs < lastElapsedMs) {
      return { valid: false, reason: 'Marcas de tiempo no monotónicas', stats: emptyStats, sanitizedEvents: [] };
    }
    if (livesLeft <= 0) {
      if (extraLifeUsed && !bonusLifeGranted) {
        bonusLifeGranted = true;
        livesLeft = 1;
      } else {
        break;
      }
    }

    const clampedElapsed = Math.min(GAME_DURATION_MS, Math.round(elapsedMs));
    const authoritativeAngle = getIndicatorAngleAtElapsedMs(clampedElapsed);
    const clientAngle = Number(raw.indicatorAngle);
    const verifiedAngle =
      Number.isFinite(clientAngle) && getAngularDistanceDeg(clientAngle, authoritativeAngle) <= 18
        ? ((clientAngle % 360) + 360) % 360
        : authoritativeAngle;

    lastElapsedMs = clampedElapsed;

    if (type === 'boss_hit' || type === 'boss_miss') {
      if (!activeBoss) {
        // Fallback safety if client event drifted slightly
        continue;
      }
      const targetAngle = Number(raw.fishAngle);
      const safeTarget = Number.isFinite(targetAngle) ? ((targetAngle % 360) + 360) % 360 : verifiedAngle;
      const diff = getAngularDistanceDeg(verifiedAngle, safeTarget);

      if (type === 'boss_hit' && diff <= activeBoss.hitWindowDeg + 4) {
        activeBoss.hitsDone++;
        score += 50; // Small feedback bonus per strike landed
        sanitizedEvents.push({
          type: 'boss_hit',
          fishIndex: Number.isInteger(fishIndex) ? fishIndex : i,
          elapsedMs: clampedElapsed,
          indicatorAngle: verifiedAngle,
          fishAngle: safeTarget,
          bossType: activeBoss.type,
          reactionMs,
        });
        if (activeBoss.hitsDone >= activeBoss.requiredHits) {
          score += activeBoss.bonusPoints;
          bossStage++;
          fishSinceLastBoss = 0; // Require 3 fresh common fish before the next boss!
          activeBoss = null;
        }
      } else {
        // Missing once loses the boss AND costs 1 life!
        activeBoss = null;
        misses++;
        opportunities++;
        consecutivePerfects = 0;
        livesLeft = Math.max(0, livesLeft - 1);
        if (livesLeft === 0 && extraLifeUsed && !bonusLifeGranted) {
          bonusLifeGranted = true;
          livesLeft = 1;
        }
        sanitizedEvents.push({
          type: 'boss_miss',
          fishIndex: Number.isInteger(fishIndex) ? fishIndex : i,
          elapsedMs: clampedElapsed,
          indicatorAngle: verifiedAngle,
          fishAngle: safeTarget,
          reactionMs,
        });
      }
      continue;
    }

    // Regular fish event
    if (activeBoss) {
      continue;
    }

    const expectedFish = sequence[fishCursor];
    if (!expectedFish) break;
    fishCursor++;

    opportunities++;
    const expectedLifetime = getFishLifetimeMs(clampedElapsed);

    if (type === 'timeout') {
      // Escaped fish does NOT cost a life and does NOT reset boss hit streak!
      consecutivePerfects = 0;
      sanitizedEvents.push({
        type: 'timeout',
        fishIndex: expectedFish.index,
        elapsedMs: clampedElapsed,
        indicatorAngle: verifiedAngle,
        fishAngle: expectedFish.angle,
        reactionMs: reactionMs ?? expectedLifetime,
      });
      continue;
    }

    const diffDeg = getAngularDistanceDeg(verifiedAngle, expectedFish.angle);
    const grade = classifyAngleDiff(diffDeg);

    if (grade === 'PERFECTO') {
      catches++;
      fishSinceLastBoss++;
      perfects++;
      consecutivePerfects++;
      if (consecutivePerfects > maxCombo) maxCombo = consecutivePerfects;
      score += computeShotPoints('PERFECTO', consecutivePerfects).points;
      totalCaptureTimeMs += reactionMs ?? 600;
    } else if (grade === 'EXCELENTE') {
      catches++;
      fishSinceLastBoss++;
      excellents++;
      consecutivePerfects = 0;
      score += computeShotPoints('EXCELENTE', 0).points;
      totalCaptureTimeMs += reactionMs ?? 700;
    } else if (grade === 'BUENO') {
      catches++;
      fishSinceLastBoss++;
      goods++;
      consecutivePerfects = 0;
      score += computeShotPoints('BUENO', 0).points;
      totalCaptureTimeMs += reactionMs ?? 800;
    } else {
      misses++;
      consecutivePerfects = 0;
      livesLeft = Math.max(0, livesLeft - 1);
      if (livesLeft === 0 && extraLifeUsed && !bonusLifeGranted) {
        bonusLifeGranted = true;
        livesLeft = 1;
      }
    }

    sanitizedEvents.push({
      type: 'capture',
      fishIndex: expectedFish.index,
      elapsedMs: clampedElapsed,
      indicatorAngle: verifiedAngle,
      fishAngle: expectedFish.angle,
      reactionMs,
    });

    // Check sequential Boss trigger after a successful hit!
    if (grade !== 'FALLIDO') {
      const bossCfg = getBossForProgress(bossStage, fishSinceLastBoss);
      if (bossCfg) {
        const verifiedCfg = getBossConfigByType(bossCfg.type);
        activeBoss = {
          type: verifiedCfg.type,
          hitsDone: 0,
          requiredHits: verifiedCfg.requiredHits,
          bonusPoints: verifiedCfg.bonusPoints,
          hitWindowDeg: verifiedCfg.hitWindowDeg,
        };
      }
    }
  }

  const durationMs = livesLeft <= 0 ? Math.max(0, lastElapsedMs) : GAME_DURATION_MS;

  return {
    valid: true,
    stats: {
      score,
      catches,
      perfects,
      excellents,
      goods,
      misses,
      opportunities,
      livesLeft,
      maxCombo,
      accuracyPct: calculateAccuracyPct(catches, opportunities),
      durationMs,
      totalCaptureTimeMs,
    },
    sanitizedEvents,
  };
}
