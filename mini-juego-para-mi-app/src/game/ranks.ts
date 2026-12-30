export type RankId = 'NOVATO' | 'BRONCE' | 'PLATA' | 'ORO' | 'DIAMANTE' | 'LEYENDA';

export interface RankTier {
  id: RankId;
  label: string;
  minDays: number;
  maxDays: number | null;
  color: string;
  bgTint: string;
  borderTint: string;
  textColor: string;
}

export const RANK_TIERS: RankTier[] = [
  {
    id: 'NOVATO',
    label: 'Novato',
    minDays: 0,
    maxDays: 3,
    color: '#94a3b8',
    bgTint: 'rgba(148, 163, 184, 0.14)',
    borderTint: 'rgba(148, 163, 184, 0.35)',
    textColor: '#e2e8f0',
  },
  {
    id: 'BRONCE',
    label: 'Bronce',
    minDays: 4,
    maxDays: 7,
    color: '#d97706',
    bgTint: 'rgba(217, 119, 6, 0.16)',
    borderTint: 'rgba(217, 119, 6, 0.42)',
    textColor: '#fcd34d',
  },
  {
    id: 'PLATA',
    label: 'Plata',
    minDays: 8,
    maxDays: 14,
    color: '#cbd5e1',
    bgTint: 'rgba(203, 213, 225, 0.18)',
    borderTint: 'rgba(203, 213, 225, 0.48)',
    textColor: '#f8fafc',
  },
  {
    id: 'ORO',
    label: 'Oro',
    minDays: 15,
    maxDays: 21,
    color: '#facc15',
    bgTint: 'rgba(250, 204, 21, 0.16)',
    borderTint: 'rgba(250, 204, 21, 0.5)',
    textColor: '#fef08a',
  },
  {
    id: 'DIAMANTE',
    label: 'Diamante',
    minDays: 22,
    maxDays: 29,
    color: '#38bdf8',
    bgTint: 'rgba(56, 189, 248, 0.18)',
    borderTint: 'rgba(56, 189, 248, 0.52)',
    textColor: '#bae6fd',
  },
  {
    id: 'LEYENDA',
    label: 'Leyenda',
    minDays: 30,
    maxDays: null,
    color: '#f97316',
    bgTint: 'rgba(249, 115, 22, 0.2)',
    borderTint: 'rgba(251, 146, 60, 0.6)',
    textColor: '#fed7aa',
  },
];

export interface RankProgress {
  current: RankTier;
  next: RankTier | null;
  progressPct: number;
  daysToNext: number;
}

export function getRankForStreak(streak: number): RankTier {
  const s = Math.max(0, Math.floor(streak));
  if (s >= 30) return RANK_TIERS[5];
  if (s >= 22) return RANK_TIERS[4];
  if (s >= 15) return RANK_TIERS[3];
  if (s >= 8) return RANK_TIERS[2];
  if (s >= 4) return RANK_TIERS[1];
  return RANK_TIERS[0];
}

export function getRankProgress(streak: number): RankProgress {
  const s = Math.max(0, Math.floor(streak));
  const current = getRankForStreak(s);
  const idx = RANK_TIERS.findIndex((r) => r.id === current.id);
  const next = idx < RANK_TIERS.length - 1 ? RANK_TIERS[idx + 1] : null;
  if (!next) {
    return {
      current,
      next: null,
      progressPct: 100,
      daysToNext: 0,
    };
  }
  const base = current.minDays === 0 ? 0 : current.minDays - 1;
  const target = next.minDays;
  const pct = Math.max(0, Math.min(100, ((s - base) / (target - base)) * 100));
  return {
    current,
    next,
    progressPct: Math.round(pct),
    daysToNext: Math.max(1, target - s),
  };
}
