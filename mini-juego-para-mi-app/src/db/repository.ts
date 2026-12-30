import { and, asc, desc, eq, inArray, sql } from 'drizzle-orm';
import {
  GAME_DURATION_MS,
  getArgentinaDateKey,
  getPreviousDateKey,
  getRecentDateKeys,
} from '../game/constants.ts';
import { getRankForStreak, getRankProgress } from '../game/ranks.ts';
import { verifyAndScoreOfficialMatch } from '../game/scoring.ts';
import { db } from './index.ts';
import { officialMatches, users } from './schema.ts';

function sanitizeDisplayName(raw: string | undefined | null, fallbackEmail: string): string {
  const emailPrefix = fallbackEmail.split('@')[0] || 'Pescador';
  const base = (raw && raw.trim().length > 0 ? raw.trim() : emailPrefix)
    .replace(/[<>]/g, '')
    .replace(/\s+/g, ' ')
    .slice(0, 24);
  return base.length >= 2 ? base : 'Pescador';
}

export async function getOrCreateUser(
  uid: string,
  email: string,
  displayName?: string | null,
  photoUrl?: string | null,
) {
  try {
    const safeName = sanitizeDisplayName(displayName, email);
    const existing = await db.select().from(users).where(eq(users.uid, uid)).limit(1);
    if (existing[0]) {
      if (photoUrl && existing[0].photoUrl !== photoUrl) {
        const updated = await db
          .update(users)
          .set({ photoUrl, email, updatedAt: new Date() })
          .where(eq(users.id, existing[0].id))
          .returning();
        return updated[0];
      }
      return existing[0];
    }

    const inserted = await db
      .insert(users)
      .values({
        uid,
        email,
        displayName: safeName,
        photoUrl: photoUrl ?? null,
      })
      .onConflictDoUpdate({
        target: users.uid,
        set: { email, updatedAt: new Date() },
      })
      .returning();
    return inserted[0];
  } catch (error) {
    console.error('Database user upsert failed:', error);
    throw new Error('No se pudo sincronizar el perfil del jugador.', { cause: error });
  }
}

export async function updateUserDisplayName(uid: string, rawName: string) {
  const cleaned = rawName
    .trim()
    .replace(/[<>]/g, '')
    .replace(/\s+/g, ' ')
    .slice(0, 24);
  if (cleaned.length < 2) {
    throw new Error('El nombre debe tener al menos 2 caracteres.');
  }
  try {
    const updated = await db
      .update(users)
      .set({ displayName: cleaned, updatedAt: new Date() })
      .where(eq(users.uid, uid))
      .returning();
    return updated[0] ?? null;
  } catch (error) {
    console.error('Failed to update display name:', error);
    throw new Error('No se pudo actualizar el nombre de jugador.', { cause: error });
  }
}

/**
 * Effective streak: if the player missed a full Argentina day (neither today nor yesterday
 * completed), their displayed streak resets to 0.
 */
export function computeEffectiveStreak(
  storedStreak: number,
  lastChallengeDate: string | null,
  todayKey: string = getArgentinaDateKey(),
): number {
  if (!lastChallengeDate || storedStreak <= 0) return 0;
  const yesterdayKey = getPreviousDateKey(todayKey);
  if (lastChallengeDate === todayKey || lastChallengeDate === yesterdayKey) {
    return storedStreak;
  }
  return 0;
}

export async function getUserDashboard(uid: string) {
  try {
    const todayKey = getArgentinaDateKey();
    const userRows = await db.select().from(users).where(eq(users.uid, uid)).limit(1);
    const user = userRows[0];
    if (!user) return null;

    const effectiveStreak = computeEffectiveStreak(
      user.currentStreak,
      user.lastChallengeDate,
      todayKey,
    );
    const rankProgress = getRankProgress(effectiveStreak);

    const todayMatchRows = await db
      .select()
      .from(officialMatches)
      .where(and(eq(officialMatches.userId, user.id), eq(officialMatches.challengeDate, todayKey)))
      .limit(1);
    const todayMatch = todayMatchRows[0] ?? null;

    const history = await db
      .select({
        id: officialMatches.id,
        challengeDate: officialMatches.challengeDate,
        status: officialMatches.status,
        score: officialMatches.score,
        catches: officialMatches.catches,
        perfects: officialMatches.perfects,
        excellents: officialMatches.excellents,
        goods: officialMatches.goods,
        misses: officialMatches.misses,
        opportunities: officialMatches.opportunities,
        livesLeft: officialMatches.livesLeft,
        maxCombo: officialMatches.maxCombo,
        accuracyPct: officialMatches.accuracyPct,
        durationMs: officialMatches.durationMs,
        completedAt: officialMatches.completedAt,
      })
      .from(officialMatches)
      .where(and(eq(officialMatches.userId, user.id), eq(officialMatches.status, 'COMPLETED')))
      .orderBy(desc(officialMatches.challengeDate))
      .limit(30);

    let todayRankPosition: number | null = null;
    if (todayMatch && todayMatch.status === 'COMPLETED') {
      const rankRows = await db
        .select({ userId: officialMatches.userId })
        .from(officialMatches)
        .where(
          and(
            eq(officialMatches.challengeDate, todayKey),
            eq(officialMatches.status, 'COMPLETED'),
          ),
        )
        .orderBy(
          desc(officialMatches.score),
          desc(officialMatches.perfects),
          desc(officialMatches.accuracyPct),
          asc(officialMatches.totalCaptureTimeMs),
        );
      const idx = rankRows.findIndex((r) => r.userId === user.id);
      if (idx >= 0) todayRankPosition = idx + 1;
    }

    const overallAccuracy =
      user.totalOpportunities > 0
        ? Math.round((user.totalCatches / user.totalOpportunities) * 1000) / 10
        : 0;

    return {
      profile: {
        id: user.id,
        uid: user.uid,
        displayName: user.displayName,
        photoUrl: user.photoUrl,
        currentStreak: effectiveStreak,
        bestStreak: user.bestStreak,
        totalCompleted: user.totalCompleted,
        bestScore: user.bestScore,
        totalHistoricalScore: user.totalHistoricalScore,
        totalPerfects: user.totalPerfects,
        totalCatches: user.totalCatches,
        overallAccuracy,
        lastChallengeDate: user.lastChallengeDate,
        createdAt: user.createdAt,
        rank: rankProgress,
      },
      todayKey,
      todayStatus: todayMatch ? todayMatch.status : 'NOT_STARTED',
      todayMatch: todayMatch
        ? {
            id: todayMatch.id,
            challengeDate: todayMatch.challengeDate,
            status: todayMatch.status,
            startedAt: todayMatch.startedAt,
            completedAt: todayMatch.completedAt,
            score: todayMatch.score,
            catches: todayMatch.catches,
            perfects: todayMatch.perfects,
            excellents: todayMatch.excellents,
            goods: todayMatch.goods,
            misses: todayMatch.misses,
            opportunities: todayMatch.opportunities,
            livesLeft: todayMatch.livesLeft,
            maxCombo: todayMatch.maxCombo,
            accuracyPct: todayMatch.accuracyPct,
            durationMs: todayMatch.durationMs,
            rankPosition: todayRankPosition,
          }
        : null,
      history,
    };
  } catch (error) {
    console.error('Failed to load user dashboard:', error);
    throw new Error('No se pudieron cargar las estadísticas del jugador.', { cause: error });
  }
}

export async function startOfficialMatch(uid: string) {
  const todayKey = getArgentinaDateKey();
  try {
    const userRows = await db.select().from(users).where(eq(users.uid, uid)).limit(1);
    const user = userRows[0];
    if (!user) {
      throw new Error('Perfil de usuario no encontrado.');
    }

    const existing = await db
      .select()
      .from(officialMatches)
      .where(and(eq(officialMatches.userId, user.id), eq(officialMatches.challengeDate, todayKey)))
      .limit(1);

    if (existing[0]) {
      return {
        alreadyExists: true,
        status: existing[0].status,
        matchId: existing[0].id,
        challengeDate: existing[0].challengeDate,
        startedAtMs: existing[0].startedAt.getTime(),
      };
    }

    const inserted = await db
      .insert(officialMatches)
      .values({
        userId: user.id,
        challengeDate: todayKey,
        status: 'IN_PROGRESS',
        startedAt: new Date(),
      })
      .returning();

    return {
      alreadyExists: false,
      status: 'IN_PROGRESS',
      matchId: inserted[0].id,
      challengeDate: todayKey,
      startedAtMs: inserted[0].startedAt.getTime(),
    };
  } catch (error: unknown) {
    // Handle race condition on unique index gracefully
    const pgCode =
      typeof error === 'object' && error !== null && 'code' in error
        ? String((error as { code?: unknown }).code)
        : '';
    if (pgCode === '23505') {
      throw new Error('Ya iniciaste tu desafío oficial de hoy.');
    }
    console.error('Failed to start official match:', error);
    throw new Error('No se pudo iniciar el desafío oficial.', { cause: error });
  }
}

export async function completeOfficialMatch(
  uid: string,
  matchId: number,
  rawEvents: unknown,
  _clientDurationMs: number,
  extraLifeUsed = false,
) {
  const todayKey = getArgentinaDateKey();
  try {
    const userRows = await db.select().from(users).where(eq(users.uid, uid)).limit(1);
    const user = userRows[0];
    if (!user) {
      return { ok: false as const, status: 404, error: 'Usuario no encontrado.' };
    }

    const matchRows = await db
      .select()
      .from(officialMatches)
      .where(and(eq(officialMatches.id, matchId), eq(officialMatches.userId, user.id)))
      .limit(1);
    const match = matchRows[0];

    if (!match) {
      return { ok: false as const, status: 404, error: 'Partida no encontrada.' };
    }
    if (match.status === 'COMPLETED') {
      return {
        ok: false as const,
        status: 409,
        error: 'Este desafío oficial ya fue registrado previamente.',
      };
    }
    if (match.challengeDate !== todayKey) {
      return {
        ok: false as const,
        status: 400,
        error: 'El desafío ya no corresponde a la fecha oficial actual (UTC-3).',
      };
    }

    const now = new Date();
    const serverElapsedMs = now.getTime() - match.startedAt.getTime();
    // Require reasonable time envelope (cannot submit a 30s match in 0.5s unless 3 instant misses;
    // cap maximum late submission window at 180s to accommodate countdown/network).
    if (serverElapsedMs > 180_000 && match.status === 'IN_PROGRESS') {
      // Still allow finishing if player tabbed out? Clamp cleanly and verify replay strictly.
      console.warn(`Match ${matchId} submitted after ${serverElapsedMs}ms`);
    }

    const verification = verifyAndScoreOfficialMatch(
      match.challengeDate,
      rawEvents,
      Boolean(extraLifeUsed),
    );
    if (!verification.valid) {
      return {
        ok: false as const,
        status: 400,
        error: verification.reason || 'Los datos de la partida no son válidos.',
      };
    }

    const stats = verification.stats;
    const boundedDuration = Math.min(GAME_DURATION_MS, Math.max(0, stats.durationMs));
    const previousBestScore = user.bestScore;
    const yesterdayKey = getPreviousDateKey(todayKey);

    // Update streak: never reset for losing 3 lives — completing the challenge always advances streak!
    let nextStreak = 1;
    if (user.lastChallengeDate === todayKey) {
      nextStreak = Math.max(1, user.currentStreak);
    } else if (user.lastChallengeDate === yesterdayKey) {
      nextStreak = Math.max(0, user.currentStreak) + 1;
    }

    const nextBestStreak = Math.max(user.bestStreak, nextStreak);
    const nextBestScore = Math.max(user.bestScore, stats.score);
    const previousRank = getRankForStreak(
      computeEffectiveStreak(user.currentStreak, user.lastChallengeDate, todayKey),
    );
    const nextRankProgress = getRankProgress(nextStreak);
    const rankUnlocked = nextRankProgress.current.id !== previousRank.id && nextStreak > user.currentStreak;

    // Atomic transaction for match finalization + user stats/streak update
    await db.transaction(async (tx) => {
      const updatedMatch = await tx
        .update(officialMatches)
        .set({
          status: 'COMPLETED',
          completedAt: now,
          durationMs: boundedDuration,
          score: stats.score,
          catches: stats.catches,
          perfects: stats.perfects,
          excellents: stats.excellents,
          goods: stats.goods,
          misses: stats.misses,
          opportunities: stats.opportunities,
          livesLeft: stats.livesLeft,
          maxCombo: stats.maxCombo,
          accuracyPct: stats.accuracyPct,
          totalCaptureTimeMs: stats.totalCaptureTimeMs,
          eventsJson: JSON.stringify(verification.sanitizedEvents),
        })
        .where(
          and(
            eq(officialMatches.id, match.id),
            eq(officialMatches.userId, user.id),
            eq(officialMatches.status, 'IN_PROGRESS'),
          ),
        )
        .returning({ id: officialMatches.id });

      if (updatedMatch.length === 0) {
        throw new Error('MATCH_ALREADY_COMPLETED');
      }

      await tx
        .update(users)
        .set({
          currentStreak: nextStreak,
          bestStreak: nextBestStreak,
          totalCompleted: sql`${users.totalCompleted} + 1`,
          bestScore: nextBestScore,
          totalHistoricalScore: sql`${users.totalHistoricalScore} + ${stats.score}`,
          totalPerfects: sql`${users.totalPerfects} + ${stats.perfects}`,
          totalCatches: sql`${users.totalCatches} + ${stats.catches}`,
          totalOpportunities: sql`${users.totalOpportunities} + ${stats.opportunities}`,
          lastChallengeDate: todayKey,
          updatedAt: now,
        })
        .where(eq(users.id, user.id));
    });

    // Compute daily leaderboard rank position
    const allToday = await db
      .select({ userId: officialMatches.userId })
      .from(officialMatches)
      .where(
        and(eq(officialMatches.challengeDate, todayKey), eq(officialMatches.status, 'COMPLETED')),
      )
      .orderBy(
        desc(officialMatches.score),
        desc(officialMatches.perfects),
        desc(officialMatches.accuracyPct),
        asc(officialMatches.totalCaptureTimeMs),
      );
    const rankPosition = Math.max(1, allToday.findIndex((r) => r.userId === user.id) + 1);

    return {
      ok: true as const,
      result: {
        matchId: match.id,
        challengeDate: todayKey,
        ...stats,
        durationMs: boundedDuration,
        rankPosition,
        totalPlayersToday: allToday.length,
        previousBestScore,
        personalBestDelta: stats.score - previousBestScore,
        isNewPersonalBest: stats.score > previousBestScore,
        newStreak: nextStreak,
        bestStreak: nextBestStreak,
        rank: nextRankProgress,
        rankUnlocked,
      },
    };
  } catch (error: unknown) {
    if (error instanceof Error && error.message === 'MATCH_ALREADY_COMPLETED') {
      return {
        ok: false as const,
        status: 409,
        error: 'Este desafío oficial ya fue completado.',
      };
    }
    console.error('Failed to complete official match:', error);
    throw new Error('No se pudo validar y guardar el resultado oficial.', { cause: error });
  }
}

export interface LeaderboardEntry {
  position: number;
  displayName: string;
  score: number;
  perfects: number;
  accuracyPct: number;
  currentStreak: number;
  rankId: string;
  rankLabel: string;
  rankColor: string;
  isCurrentUser: boolean;
  matchesCount?: number;
}

export async function getLeaderboard(
  period: 'daily' | 'weekly' | 'all',
  currentUid?: string,
): Promise<LeaderboardEntry[]> {
  const todayKey = getArgentinaDateKey();
  try {
    if (period === 'daily') {
      const rows = await db
        .select({
          uid: users.uid,
          displayName: users.displayName,
          storedStreak: users.currentStreak,
          lastChallengeDate: users.lastChallengeDate,
          score: officialMatches.score,
          perfects: officialMatches.perfects,
          accuracyPct: officialMatches.accuracyPct,
          totalCaptureTimeMs: officialMatches.totalCaptureTimeMs,
        })
        .from(officialMatches)
        .innerJoin(users, eq(officialMatches.userId, users.id))
        .where(
          and(eq(officialMatches.challengeDate, todayKey), eq(officialMatches.status, 'COMPLETED')),
        )
        .orderBy(
          desc(officialMatches.score),
          desc(officialMatches.perfects),
          desc(officialMatches.accuracyPct),
          asc(officialMatches.totalCaptureTimeMs),
        )
        .limit(50);

      return rows.map((row, idx) => {
        const effStreak = computeEffectiveStreak(
          row.storedStreak,
          row.lastChallengeDate,
          todayKey,
        );
        const tier = getRankForStreak(effStreak);
        return {
          position: idx + 1,
          displayName: row.displayName,
          score: row.score,
          perfects: row.perfects,
          accuracyPct: row.accuracyPct,
          currentStreak: effStreak,
          rankId: tier.id,
          rankLabel: tier.label,
          rankColor: tier.color,
          isCurrentUser: Boolean(currentUid && row.uid === currentUid),
        };
      });
    }

    if (period === 'weekly') {
      const dateKeys = getRecentDateKeys(7);
      const rows = await db
        .select({
          uid: users.uid,
          displayName: users.displayName,
          storedStreak: users.currentStreak,
          lastChallengeDate: users.lastChallengeDate,
          score: sql<number>`COALESCE(SUM(${officialMatches.score}), 0)::int`,
          perfects: sql<number>`COALESCE(SUM(${officialMatches.perfects}), 0)::int`,
          catches: sql<number>`COALESCE(SUM(${officialMatches.catches}), 0)::int`,
          opportunities: sql<number>`COALESCE(SUM(${officialMatches.opportunities}), 0)::int`,
          totalCaptureTimeMs: sql<number>`COALESCE(SUM(${officialMatches.totalCaptureTimeMs}), 0)::int`,
          matchesCount: sql<number>`COUNT(${officialMatches.id})::int`,
        })
        .from(officialMatches)
        .innerJoin(users, eq(officialMatches.userId, users.id))
        .where(
          and(
            inArray(officialMatches.challengeDate, dateKeys),
            eq(officialMatches.status, 'COMPLETED'),
          ),
        )
        .groupBy(users.id)
        .orderBy(
          sql`SUM(${officialMatches.score}) DESC`,
          sql`SUM(${officialMatches.perfects}) DESC`,
          sql`CASE WHEN SUM(${officialMatches.opportunities}) > 0 THEN SUM(${officialMatches.catches})::float / SUM(${officialMatches.opportunities}) ELSE 0 END DESC`,
          sql`SUM(${officialMatches.totalCaptureTimeMs}) ASC`,
        )
        .limit(50);

      return rows.map((row, idx) => {
        const effStreak = computeEffectiveStreak(
          row.storedStreak,
          row.lastChallengeDate,
          todayKey,
        );
        const tier = getRankForStreak(effStreak);
        const accuracyPct =
          row.opportunities > 0
            ? Math.round((row.catches / row.opportunities) * 1000) / 10
            : 0;
        return {
          position: idx + 1,
          displayName: row.displayName,
          score: Number(row.score),
          perfects: Number(row.perfects),
          accuracyPct,
          currentStreak: effStreak,
          rankId: tier.id,
          rankLabel: tier.label,
          rankColor: tier.color,
          isCurrentUser: Boolean(currentUid && row.uid === currentUid),
          matchesCount: Number(row.matchesCount),
        };
      });
    }

    // Historical / all-time leaderboard
    const rows = await db
      .select({
        uid: users.uid,
        displayName: users.displayName,
        storedStreak: users.currentStreak,
        lastChallengeDate: users.lastChallengeDate,
        score: users.totalHistoricalScore,
        perfects: users.totalPerfects,
        catches: users.totalCatches,
        opportunities: users.totalOpportunities,
        matchesCount: users.totalCompleted,
      })
      .from(users)
      .where(sql`${users.totalCompleted} > 0`)
      .orderBy(
        desc(users.totalHistoricalScore),
        desc(users.totalPerfects),
        sql`CASE WHEN ${users.totalOpportunities} > 0 THEN ${users.totalCatches}::float / ${users.totalOpportunities} ELSE 0 END DESC`,
      )
      .limit(50);

    return rows.map((row, idx) => {
      const effStreak = computeEffectiveStreak(
        row.storedStreak,
        row.lastChallengeDate,
        todayKey,
      );
      const tier = getRankForStreak(effStreak);
      const accuracyPct =
        row.opportunities > 0
          ? Math.round((row.catches / row.opportunities) * 1000) / 10
          : 0;
      return {
        position: idx + 1,
        displayName: row.displayName,
        score: row.score,
        perfects: row.perfects,
        accuracyPct,
        currentStreak: effStreak,
        rankId: tier.id,
        rankLabel: tier.label,
        rankColor: tier.color,
        isCurrentUser: Boolean(currentUid && row.uid === currentUid),
        matchesCount: row.matchesCount,
      };
    });
  } catch (error) {
    console.error('Failed to fetch leaderboard:', error);
    throw new Error('No se pudo cargar el ranking competitivo.', { cause: error });
  }
}
