import { Heart, RotateCcw, Trophy } from 'lucide-react';
import { MAX_LIVES, formatScore } from '../game/constants.ts';
import type { RankProgress } from '../game/ranks.ts';
import { RankEmblem } from './RankEmblem.tsx';

export interface DisplayResultData {
  isOfficial: boolean;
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
  rankPosition?: number | null;
  totalPlayersToday?: number;
  previousBestScore?: number;
  personalBestDelta?: number;
  isNewPersonalBest?: boolean;
  newStreak?: number;
  rank?: RankProgress;
  rankUnlocked?: boolean;
  capturedShark?: boolean;
}

interface ResultsScreenProps {
  data: DisplayResultData;
  isSaving: boolean;
  saveError: string | null;
  onViewRanking: () => void;
  onPractice: () => void;
  onHome: () => void;
}

export function ResultsScreen({
  data,
  isSaving,
  saveError,
  onViewRanking,
  onPractice,
  onHome,
}: ResultsScreenProps) {
  const delta = data.personalBestDelta ?? 0;
  const deltaLabel =
    delta > 0 ? `+${formatScore(delta)}` : delta < 0 ? formatScore(delta) : '0';

  return (
    <div className="absolute inset-0 z-30 flex items-center justify-center bg-[#02121a]/74 p-3.5 backdrop-blur-sm">
      <div className="panel-scroll max-h-[90%] w-full rounded-2xl border border-cyan-100/20 bg-[#062431]/94 p-5 text-slate-50 shadow-2xl animate-float-up">
        <div className="text-center">
          <p className="text-xs font-medium text-cyan-300">
            {data.isOfficial ? 'Desafío oficial completado' : 'Resultado de práctica'}
          </p>
          <p className="mt-1 font-display text-6xl font-extrabold leading-none tracking-tight text-amber-300 tabular-nums">
            {formatScore(data.score)}
          </p>
          <p className="mt-1 text-xs font-medium text-slate-300">puntos finales</p>

          {data.isOfficial && data.isNewPersonalBest && (
            <p className="mt-2 inline-block text-sm font-bold text-emerald-300">
              ¡Nuevo récord personal!
            </p>
          )}
        </div>

        {isSaving && (
          <p className="mt-3 text-center text-xs text-cyan-200">
            Validando puntuación en el servidor...
          </p>
        )}
        {saveError && (
          <p className="mt-3 rounded-lg bg-rose-500/20 px-3 py-2 text-center text-xs text-rose-200">
            {saveError}
          </p>
        )}

        {data.capturedShark && (
          <div className="mt-4 flex items-center gap-3 rounded-xl border border-amber-300/65 bg-gradient-to-r from-amber-500/20 via-cyan-500/15 to-amber-500/20 px-3.5 py-2.5">
            <img
              src="/assets/aistudio/Tibur_n_saltando_entre_salpicaduras_033d1771.png"
              alt="Tiburón"
              className="h-11 w-11 shrink-0 object-contain drop-shadow"
            />
            <div className="min-w-0 text-left">
              <p className="text-[10px] font-bold uppercase tracking-widest text-amber-300">
                Super logro desbloqueado
              </p>
              <p className="font-display text-xl font-extrabold leading-tight text-white">
                CAZADOR DEL TIBURÓN
              </p>
            </div>
          </div>
        )}

        {/* Official rank & streak strip */}
        {data.isOfficial && data.rank && (
          <div className="mt-5 flex items-center justify-between gap-3 rounded-xl border border-white/10 bg-white/5 px-4 py-3">
            <div className="flex items-center gap-3">
              <RankEmblem rankId={data.rank.current.id} size={36} />
              <div>
                <p className="text-sm font-bold text-white">
                  Rango {data.rank.current.label}
                  {data.rankUnlocked ? ' · ¡Desbloqueado!' : ''}
                </p>
                <p className="text-xs text-slate-300 tabular-nums">
                  Racha actual: {data.newStreak ?? 0} {(data.newStreak ?? 0) === 1 ? 'día' : 'días'}
                </p>
              </div>
            </div>
            {data.rankPosition ? (
              <div className="text-right">
                <p className="font-display text-2xl font-extrabold leading-none text-white tabular-nums">
                  #{data.rankPosition}
                </p>
                <p className="text-[11px] text-cyan-200/80">
                  en ranking hoy
                </p>
              </div>
            ) : null}
          </div>
        )}

        {/* Personal best comparison */}
        {data.isOfficial && typeof data.previousBestScore === 'number' && (
          <div className="mt-4 flex items-center justify-between border-y border-white/10 py-3 text-sm">
            <div>
              <p className="text-xs text-slate-400">Récord anterior</p>
              <p className="font-semibold text-white tabular-nums">
                {formatScore(data.previousBestScore)} pts
              </p>
            </div>
            <div className="text-right">
              <p className="text-xs text-slate-400">Diferencia</p>
              <p
                className={`font-semibold tabular-nums ${
                  delta > 0 ? 'text-emerald-300' : delta < 0 ? 'text-rose-300' : 'text-slate-200'
                }`}
              >
                {deltaLabel} pts
              </p>
            </div>
          </div>
        )}

        {/* Stats breakdown grid */}
        <div className="mt-4 grid grid-cols-3 gap-x-3 gap-y-4 text-center">
          <div>
            <p className="font-display text-2xl font-bold text-white tabular-nums">
              {data.catches}
            </p>
            <p className="text-[11px] text-slate-300">Capturas</p>
          </div>
          <div>
            <p className="font-display text-2xl font-bold text-amber-300 tabular-nums">
              {data.perfects}
            </p>
            <p className="text-[11px] text-slate-300">Perfectas</p>
          </div>
          <div>
            <p className="font-display text-2xl font-bold text-cyan-300 tabular-nums">
              {data.accuracyPct.toFixed(1)}%
            </p>
            <p className="text-[11px] text-slate-300">Precisión</p>
          </div>
          <div>
            <p className="font-display text-2xl font-bold text-white tabular-nums">
              {data.maxCombo}
            </p>
            <p className="text-[11px] text-slate-300">Combo máx.</p>
          </div>
          <div>
            <p className="font-display text-2xl font-bold text-rose-300 tabular-nums">
              {data.misses}
            </p>
            <p className="text-[11px] text-slate-300">Fallos</p>
          </div>
          <div className="flex flex-col items-center justify-center">
            <div className="flex items-center gap-0.5">
              {Array.from({ length: MAX_LIVES }, (_, idx) => (
                <Heart
                  key={idx}
                  className={`h-4 w-4 ${
                    idx < data.livesLeft
                      ? 'fill-rose-500 text-rose-400'
                      : 'fill-slate-700 text-slate-600'
                  }`}
                />
              ))}
            </div>
            <p className="mt-1 text-[11px] text-slate-300">Vidas</p>
          </div>
        </div>

        {/* Sub-breakdown quiet line */}
        <p className="mt-4 text-center text-xs text-slate-400 tabular-nums">
          Excelentes: {data.excellents} · Buenas: {data.goods} · Duración: {(data.durationMs / 1000).toFixed(1)}s
        </p>

        {/* Actions */}
        <div className="mt-5 flex flex-col gap-2.5">
          {data.isOfficial ? (
            <button
              type="button"
              onClick={onViewRanking}
              className="flex h-12 w-full items-center justify-center gap-2 rounded-xl bg-orange-500 font-display text-xl font-extrabold tracking-wide text-white transition-colors hover:bg-orange-400 cursor-pointer"
            >
              <Trophy className="h-5 w-5" />
              VER RANKING
            </button>
          ) : (
            <button
              type="button"
              onClick={onPractice}
              className="flex h-12 w-full items-center justify-center gap-2 rounded-xl bg-orange-500 font-display text-xl font-extrabold tracking-wide text-white transition-colors hover:bg-orange-400 cursor-pointer"
            >
              <RotateCcw className="h-5 w-5" />
              PRACTICAR DE NUEVO
            </button>
          )}

          <div className="grid grid-cols-2 gap-2.5">
            {data.isOfficial && (
              <button
                type="button"
                onClick={onPractice}
                className="h-11 rounded-xl border border-white/15 bg-white/5 text-sm font-semibold text-cyan-100 transition-colors hover:bg-white/10 cursor-pointer"
              >
                Practicar
              </button>
            )}
            <button
              type="button"
              onClick={onHome}
              className={`h-11 rounded-xl border border-white/15 bg-white/5 text-sm font-semibold text-slate-100 transition-colors hover:bg-white/10 cursor-pointer ${
                data.isOfficial ? '' : 'col-span-2'
              }`}
            >
              Volver al inicio
            </button>
          </div>
        </div>
      </div>
    </div>
  );
}
