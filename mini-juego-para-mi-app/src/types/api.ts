import type { RankProgress } from '../game/ranks.ts';

export interface DailyInfoResponse {
  challengeDate: string;
  nextResetMs: number;
  serverTimeMs: number;
  timezone: string;
}

export interface PlayerProfile {
  id: number;
  uid: string;
  displayName: string;
  photoUrl: string | null;
  currentStreak: number;
  bestStreak: number;
  totalCompleted: number;
  bestScore: number;
  totalHistoricalScore: number;
  totalPerfects: number;
  totalCatches: number;
  overallAccuracy: number;
  lastChallengeDate: string | null;
  createdAt: string;
  rank: RankProgress;
}

export interface MatchSummary {
  id: number;
  challengeDate: string;
  status: string;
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
  completedAt: string | null;
  rankPosition?: number | null;
}

export interface DashboardResponse {
  profile: PlayerProfile;
  todayKey: string;
  todayStatus: 'NOT_STARTED' | 'IN_PROGRESS' | 'COMPLETED';
  todayMatch: MatchSummary | null;
  history: MatchSummary[];
}

export interface CompleteMatchResponse {
  matchId: number;
  challengeDate: string;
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
  rankPosition: number;
  totalPlayersToday: number;
  previousBestScore: number;
  personalBestDelta: number;
  isNewPersonalBest: boolean;
  newStreak: number;
  bestStreak: number;
  rank: RankProgress;
  rankUnlocked: boolean;
}

export interface LeaderboardEntryDto {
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
