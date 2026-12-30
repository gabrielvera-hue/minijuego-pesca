import { useEffect, useState } from 'react';
import { formatScore } from '../game/constants.ts';
import { authFetch } from '../lib/firebase.ts';
import type { LeaderboardEntryDto } from '../types/api.ts';
import { RankEmblem } from './RankEmblem.tsx';

type Period = 'daily' | 'weekly' | 'all';

interface LeaderboardPanelProps {
  isSignedIn: boolean;
}

export function LeaderboardPanel({ isSignedIn }: LeaderboardPanelProps) {
  const [period, setPeriod] = useState<Period>('daily');
  const [entries, setEntries] = useState<LeaderboardEntryDto[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    let cancelled = false;
    async function load() {
      setLoading(true);
      setError(null);
      try {
        const res = isSignedIn
          ? await authFetch(`/api/leaderboard?period=${period}`)
          : await fetch(`/api/leaderboard?period=${period}`);
        if (!res.ok) {
          throw new Error('No se pudo cargar la tabla.');
        }
        const json = (await res.json()) as { entries: LeaderboardEntryDto[] };
        if (!cancelled) {
          setEntries(json.entries ?? []);
        }
      } catch (err) {
        if (!cancelled) {
          setError(err instanceof Error ? err.message : 'Error de conexión.');
        }
      } finally {
        if (!cancelled) setLoading(false);
      }
    }
    load();
    return () => {
      cancelled = true;
    };
  }, [period, isSignedIn]);

  const tabs: { id: Period; label: string }[] = [
    { id: 'daily', label: 'Diario' },
    { id: 'weekly', label: 'Semanal' },
    { id: 'all', label: 'Histórico' },
  ];

  return (
    <div className="flex h-full flex-col">
      {/* Segmented interactive period selector */}
      <div className="flex items-center gap-1 rounded-xl bg-black/25 p-1">
        {tabs.map((tab) => (
          <button
            key={tab.id}
            type="button"
            onClick={() => setPeriod(tab.id)}
            className={`flex-1 whitespace-nowrap rounded-lg py-2 text-xs font-semibold transition-colors cursor-pointer ${
              period === tab.id
                ? 'bg-orange-500 text-white shadow-sm'
                : 'text-cyan-100/75 hover:bg-white/5 hover:text-white'
            }`}
          >
            {tab.label}
          </button>
        ))}
      </div>

      <p className="mt-2.5 text-center text-[11px] text-slate-300/80">
        {period === 'daily'
          ? 'Desafío oficial de hoy (UTC-3)'
          : period === 'weekly'
            ? 'Suma de los últimos 7 desafíos diarios'
            : 'Puntuación acumulada histórica'}
      </p>

      {/* Rows */}
      <div className="panel-scroll mt-3 flex-1 space-y-2 pr-0.5">
        {loading && (
          <div className="py-12 text-center text-sm text-cyan-100/70">
            Cargando posiciones...
          </div>
        )}
        {!loading && error && (
          <div className="rounded-xl bg-rose-500/20 p-4 text-center text-xs text-rose-200">
            {error}
          </div>
        )}
        {!loading && !error && entries.length === 0 && (
          <div className="py-12 text-center">
            <p className="text-sm font-semibold text-white">
              Todavía no hay resultados registrados
            </p>
            <p className="mt-1 text-xs text-slate-300">
              Completa el desafío oficial de hoy para liderar la tabla.
            </p>
          </div>
        )}
        {!loading &&
          !error &&
          entries.map((entry) => (
            <div
              key={`${entry.position}-${entry.displayName}`}
              className={`flex items-center gap-3 rounded-xl border px-3 py-2.5 ${
                entry.isCurrentUser
                  ? 'border-amber-300/50 bg-amber-400/12'
                  : 'border-white/8 bg-white/[0.04]'
              }`}
            >
              <span
                className={`w-7 shrink-0 text-center font-display text-xl font-extrabold tabular-nums ${
                  entry.position === 1
                    ? 'text-amber-300'
                    : entry.position === 2
                      ? 'text-slate-200'
                      : entry.position === 3
                        ? 'text-orange-300'
                        : 'text-slate-400'
                }`}
              >
                {entry.position}
              </span>

              <RankEmblem rankId={entry.rankId} size={28} className="shrink-0" />

              <div className="min-w-0 flex-1">
                <p className="truncate text-sm font-semibold text-white">
                  {entry.displayName}
                  {entry.isCurrentUser ? ' (Tú)' : ''}
                </p>
                <p className="text-[11px] text-slate-300 tabular-nums">
                  {entry.rankLabel} · Racha {entry.currentStreak}d · {entry.accuracyPct.toFixed(0)}% prec.
                </p>
              </div>

              <div className="shrink-0 text-right">
                <p className="font-display text-xl font-extrabold leading-none text-amber-300 tabular-nums">
                  {formatScore(entry.score)}
                </p>
                <p className="mt-0.5 text-[10px] text-slate-400 tabular-nums">
                  {entry.perfects} perf.
                </p>
              </div>
            </div>
          ))}
      </div>
    </div>
  );
}
