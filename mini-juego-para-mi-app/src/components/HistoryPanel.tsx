import { Heart } from 'lucide-react';
import { MAX_LIVES, formatScore } from '../game/constants.ts';
import type { MatchSummary } from '../types/api.ts';

interface HistoryPanelProps {
  isSignedIn: boolean;
  history: MatchSummary[];
  onSignIn: () => void;
}

export function HistoryPanel({ isSignedIn, history, onSignIn }: HistoryPanelProps) {
  if (!isSignedIn) {
    return (
      <div className="flex h-full flex-col items-center justify-center py-10 text-center">
        <p className="text-sm font-semibold text-white">
          Tu historial diario se guarda en la nube
        </p>
        <p className="mt-1 max-w-xs text-xs text-slate-300">
          Inicia sesión con Google para consultar todas tus partidas oficiales anteriores.
        </p>
        <button
          type="button"
          onClick={onSignIn}
          className="mt-4 h-11 rounded-xl bg-orange-500 px-5 text-sm font-bold text-white transition-colors hover:bg-orange-400 cursor-pointer"
        >
          Iniciar sesión con Google
        </button>
      </div>
    );
  }

  if (history.length === 0) {
    return (
      <div className="py-12 text-center">
        <p className="text-sm font-semibold text-white">Sin partidas oficiales aún</p>
        <p className="mt-1 text-xs text-slate-300">
          Tu historial aparecerá aquí al finalizar tu primer desafío diario.
        </p>
      </div>
    );
  }

  return (
    <div className="panel-scroll h-full space-y-2 pr-0.5">
      {history.map((item) => (
        <div
          key={item.id}
          className="flex items-center justify-between gap-3 rounded-xl border border-white/8 bg-white/[0.04] px-3.5 py-3"
        >
          <div className="min-w-0">
            <p className="text-sm font-semibold text-white tabular-nums">
              {item.challengeDate}
            </p>
            <p className="mt-0.5 text-xs text-slate-300 tabular-nums">
              {item.catches} capt. · {item.perfects} perf. · {item.accuracyPct.toFixed(0)}% prec. · combo {item.maxCombo}
            </p>
          </div>
          <div className="shrink-0 text-right">
            <p className="font-display text-2xl font-extrabold leading-none text-amber-300 tabular-nums">
              {formatScore(item.score)}
            </p>
            <div className="mt-1 flex items-center justify-end gap-0.5">
              {Array.from({ length: MAX_LIVES }, (_, idx) => (
                <Heart
                  key={idx}
                  className={`h-3 w-3 ${
                    idx < item.livesLeft
                      ? 'fill-rose-500 text-rose-400'
                      : 'fill-slate-700 text-slate-600'
                  }`}
                />
              ))}
            </div>
          </div>
        </div>
      ))}
    </div>
  );
}
