import { Heart, Infinity as InfinityIcon, X } from 'lucide-react';
import { MAX_LIVES, formatScore } from '../game/constants.ts';
import type { HudSnapshot } from '../game/engine.ts';

interface GameHudProps {
  hud: HudSnapshot;
  onExitPractice?: () => void;
}

export function GameHud({ hud, onExitPractice }: GameHudProps) {
  const remainingSec = Math.max(0, hud.remainingMs / 1000);
  const isUrgent =
    !hud.devInfiniteLives && hud.phase === 'PLAYING' && remainingSec <= 10 && remainingSec > 0;
  const formattedTime = remainingSec.toFixed(1);

  return (
    <div className="pointer-events-none absolute inset-0 z-20 flex flex-col justify-between safe-top safe-bottom px-3.5">
      {/* Top block: minimal HUD bar + optional Boss encounter strip */}
      <div className="flex w-full flex-col gap-2 pt-1">
        <div className="flex w-full items-center justify-between gap-2">
          {/* Timer */}
          <div
            className={`flex min-w-[74px] flex-col items-start rounded-xl border border-white/15 bg-[#051e29]/76 px-3 py-1.5 backdrop-blur-sm ${
              isUrgent ? 'border-rose-400/50 text-rose-300 animate-urgent-pulse' : 'text-white'
            }`}
          >
            <span className="text-[10px] font-medium leading-none text-cyan-200/75">
              Tiempo
            </span>
            <span className="font-display text-2xl font-extrabold leading-tight tabular-nums">
              {hud.devInfiniteLives ? (
                <InfinityIcon className="my-0.5 h-6 w-6 text-cyan-200" />
              ) : (
                `${formattedTime}s`
              )}
            </span>
          </div>

          {/* Three Red Hearts OR Dev Infinite Lives */}
          <div
            className="flex items-center gap-1.5 rounded-xl border border-white/15 bg-[#051e29]/76 px-3 py-2 backdrop-blur-sm"
            aria-label={
              hud.devInfiniteLives ? 'Vidas infinitas' : `${hud.lives} de ${MAX_LIVES} vidas`
            }
          >
            {hud.devInfiniteLives ? (
              <div className="flex items-center gap-1.5 text-rose-400">
                <Heart className="h-5 w-5 fill-rose-500 text-rose-400" />
                <InfinityIcon className="h-5 w-5 text-white" />
              </div>
            ) : hud.extraLifeActive ? (
              <div className="flex items-center gap-1.5">
                {Array.from({ length: MAX_LIVES }, (_, i) => (
                  <Heart
                    key={`spent-${i}`}
                    className="h-5 w-5 fill-slate-800/60 text-slate-600/70"
                  />
                ))}
                <Heart className="h-6 w-6 fill-emerald-400 text-emerald-200 drop-shadow-[0_0_8px_rgba(16,185,129,0.85)] animate-pulse" />
                <span className="font-display text-sm font-extrabold text-emerald-300 leading-none">
                  4.ª
                </span>
              </div>
            ) : (
              Array.from({ length: MAX_LIVES }, (_, i) => {
                const alive = i < hud.lives;
                const justLost = !alive && i === hud.lives && hud.lostLifeSeq > 0;
                return (
                  <Heart
                    key={`${i}-${justLost ? hud.lostLifeSeq : 'ok'}`}
                    className={`h-6 w-6 transition-all duration-200 ${
                      alive
                        ? 'fill-rose-500 text-rose-400 drop-shadow-[0_0_6px_rgba(244,63,94,0.55)]'
                        : justLost
                          ? 'fill-rose-500/40 text-rose-400/60 animate-heart-break'
                          : 'fill-slate-800/60 text-slate-600/70'
                    }`}
                  />
                );
              })
            )}
          </div>

          {/* Score */}
          <div className="flex min-w-[78px] flex-col items-end rounded-xl border border-white/15 bg-[#051e29]/76 px-3 py-1.5 backdrop-blur-sm">
            <span className="text-[10px] font-medium leading-none text-cyan-200/75">
              Puntos
            </span>
            <span className="font-display text-2xl font-extrabold leading-tight text-amber-300 tabular-nums">
              {formatScore(hud.score)}
            </span>
          </div>
        </div>

        {/* Practice mode header line + quick exit button */}
        {hud.mode === 'practice' && !hud.activeBoss && (
          <div className="flex items-center justify-between px-0.5">
            <span className="text-[11px] font-medium tracking-wide text-cyan-100/85 drop-shadow">
              {hud.devInfiniteLives
                ? 'Práctica · Vidas infinitas (Dev)'
                : 'Modo práctica · sin ranking oficial'}
            </span>
            {onExitPractice && (
              <button
                type="button"
                onPointerDown={(e) => e.stopPropagation()}
                onClick={onExitPractice}
                className="pointer-events-auto flex items-center gap-1 rounded-lg border border-white/20 bg-[#051e29]/80 px-2.5 py-1 text-[11px] font-semibold text-white backdrop-blur-sm active:scale-95 cursor-pointer"
              >
                <X className="h-3.5 w-3.5" />
                Salir
              </button>
            )}
          </div>
        )}

        {/* Active Boss encounter status bar */}
        {hud.activeBoss && (
          <div className="mx-auto flex w-full max-w-[300px] flex-col items-center rounded-xl border border-orange-300/55 bg-[#051e29]/88 px-3.5 py-2 backdrop-blur-sm animate-pop-in">
            <div className="flex w-full items-center justify-between gap-2">
              <span className="font-display text-lg font-extrabold uppercase tracking-wide text-amber-300 leading-none">
                {hud.activeBoss.label}
              </span>
              <span className="font-display text-lg font-extrabold text-white tabular-nums leading-none">
                {hud.activeBoss.hitsDone}/{hud.activeBoss.requiredHits}
              </span>
            </div>
            <div className="mt-1.5 flex w-full items-center gap-1.5">
              {Array.from({ length: hud.activeBoss.requiredHits }, (_, idx) => (
                <span
                  key={idx}
                  className={`h-2 flex-1 rounded-full transition-all duration-150 ${
                    idx < hud.activeBoss!.hitsDone
                      ? 'bg-amber-300 shadow-[0_0_8px_rgba(253,224,71,0.75)]'
                      : 'bg-white/20'
                  }`}
                />
              ))}
            </div>
            <p className="mt-1 text-[10px] font-medium text-orange-100/85">
              Toca el marcador naranja · un fallo espanta al jefe
            </p>
          </div>
        )}
      </div>

      {/* Center Countdown (start or 4th-life revive) */}
      {(hud.phase === 'COUNTDOWN' || hud.phase === 'REVIVE_COUNTDOWN') && hud.countdownValue > 0 && (
        <div className="my-auto flex flex-col items-center justify-center">
          <div
            key={`${hud.phase}-${hud.countdownValue}`}
            className={`font-display text-[112px] font-extrabold leading-none drop-shadow-[0_8px_24px_rgba(0,0,0,0.6)] animate-pop-in ${
              hud.phase === 'REVIVE_COUNTDOWN' ? 'text-emerald-300' : 'text-amber-300'
            }`}
          >
            {hud.countdownValue}
          </div>
          <p className="mt-1 text-sm font-semibold tracking-wide text-cyan-100 drop-shadow">
            {hud.phase === 'REVIVE_COUNTDOWN' ? '¡4.ª vida activada!' : '¡Prepárate!'}
          </p>
        </div>
      )}

      {/* Bottom minimal combo, hit streak to next boss & hint */}
      <div className="mb-2 flex w-full flex-col items-center gap-1.5">
        {hud.combo >= 2 && (
          <div
            key={`combo-${hud.combo}`}
            className="flex items-baseline gap-2 rounded-xl border border-amber-300/45 bg-[#051e29]/80 px-4 py-1.5 backdrop-blur-sm animate-pop-in"
          >
            <span className="font-display text-3xl font-extrabold leading-none text-amber-300 tabular-nums">
              x{hud.multiplier}
            </span>
            <span className="text-xs font-semibold text-amber-100">
              Combo perfecto · {hud.combo}
            </span>
          </div>
        )}

        {!hud.activeBoss && hud.phase === 'PLAYING' && hud.nextBossTarget && hud.nextBossLabel && (
          <div className="rounded-lg border border-white/10 bg-[#051e29]/75 px-3 py-1 text-[11px] font-semibold text-cyan-100 backdrop-blur-sm tabular-nums">
            {hud.fishSinceLastBoss >= hud.nextBossTarget
              ? `1 pez más para reintentar: ${hud.nextBossLabel}`
              : `Peces ${hud.fishSinceLastBoss}/${hud.nextBossTarget} · Próximo jefe: ${hud.nextBossLabel}`}
          </div>
        )}
        {!hud.activeBoss && hud.phase === 'PLAYING' && !hud.nextBossLabel && hud.bossStage >= 5 && (
          <div className="rounded-lg border border-amber-300/35 bg-[#051e29]/75 px-3 py-1 text-[11px] font-semibold text-amber-200 backdrop-blur-sm">
            ¡5/5 jefes capturados!
          </div>
        )}

        <p className="text-center text-xs font-medium text-cyan-100/82 drop-shadow-[0_1px_4px_rgba(0,0,0,0.75)]">
          {hud.activeBoss
            ? 'Acierta el arco naranja para atrapar al jefe'
            : 'Solo pierdes vida si fallas al tocar'}
        </p>
      </div>
    </div>
  );
}
