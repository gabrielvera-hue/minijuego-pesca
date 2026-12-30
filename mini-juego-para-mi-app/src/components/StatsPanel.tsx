import { useState } from 'react';
import { Check, LogOut } from 'lucide-react';
import { formatScore } from '../game/constants.ts';
import { RANK_TIERS } from '../game/ranks.ts';
import type { PlayerProfile } from '../types/api.ts';
import { ProfileBadgeAvatar, RankEmblem } from './RankEmblem.tsx';

interface StatsPanelProps {
  isSignedIn: boolean;
  profile: PlayerProfile | null;
  hasSharkBadge?: boolean;
  onSignIn: () => void;
  onSignOut: () => void;
  onUpdateName: (name: string) => Promise<void>;
}

export function StatsPanel({
  isSignedIn,
  profile,
  hasSharkBadge = false,
  onSignIn,
  onSignOut,
  onUpdateName,
}: StatsPanelProps) {
  const [editing, setEditing] = useState(false);
  const [draftName, setDraftName] = useState(profile?.displayName ?? '');
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState<string | null>(null);

  if (!isSignedIn || !profile) {
    return (
      <div className="flex h-full flex-col items-center justify-center py-10 text-center">
        <ProfileBadgeAvatar rankId="NOVATO" hasSharkBadge={hasSharkBadge} size={52} />
        {hasSharkBadge && (
          <p className="mt-2.5 text-xs font-bold uppercase tracking-wider text-amber-300">
            Cazador del Tiburón
          </p>
        )}
        <p className="mt-3 text-base font-bold text-white">Perfil y rangos</p>
        <p className="mt-1 max-w-xs text-xs text-slate-300">
          Conecta tu cuenta de Google para mantener tu racha diaria, desbloquear rangos y competir en el ranking oficial.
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

  const handleSaveName = async () => {
    setError(null);
    setSaving(true);
    try {
      await onUpdateName(draftName);
      setEditing(false);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'No se pudo guardar.');
    } finally {
      setSaving(false);
    }
  };

  return (
    <div className="panel-scroll h-full space-y-4 pr-0.5">
      {/* Identity */}
      <div className="flex items-center justify-between gap-3 rounded-xl border border-white/10 bg-white/[0.04] p-3.5">
        <div className="flex min-w-0 items-center gap-3">
          <ProfileBadgeAvatar
            rankId={profile.rank.current.id}
            photoUrl={profile.photoUrl}
            hasSharkBadge={hasSharkBadge}
            size={42}
            className="shrink-0"
          />
          <div className="min-w-0">
            {editing ? (
              <div className="flex items-center gap-1.5">
                <input
                  value={draftName}
                  onChange={(e) => setDraftName(e.target.value)}
                  maxLength={24}
                  className="w-36 rounded-lg border border-cyan-300/40 bg-black/35 px-2.5 py-1 text-sm text-white focus:outline-none"
                  placeholder="Tu nombre"
                />
                <button
                  type="button"
                  disabled={saving}
                  onClick={handleSaveName}
                  className="flex h-8 w-8 items-center justify-center rounded-lg bg-orange-500 text-white cursor-pointer"
                  aria-label="Guardar nombre"
                >
                  <Check className="h-4 w-4" />
                </button>
              </div>
            ) : (
              <button
                type="button"
                onClick={() => {
                  setDraftName(profile.displayName);
                  setEditing(true);
                }}
                className="truncate text-left text-base font-bold text-white hover:text-cyan-200 cursor-pointer"
              >
                {profile.displayName}
              </button>
            )}
            <p className="text-xs text-cyan-200/80">
              Rango {profile.rank.current.label} · {editing ? 'Enter o check para guardar' : 'Toca para editar'}
            </p>
            {hasSharkBadge && (
              <p className="mt-0.5 text-[11px] font-bold text-amber-300">
                Cazador del Tiburón
              </p>
            )}
          </div>
        </div>

        <button
          type="button"
          onClick={onSignOut}
          className="flex h-9 w-9 shrink-0 items-center justify-center rounded-lg border border-white/10 text-slate-300 transition-colors hover:bg-white/10 hover:text-white cursor-pointer"
          aria-label="Cerrar sesión"
          title="Cerrar sesión"
        >
          <LogOut className="h-4 w-4" />
        </button>
      </div>
      {error && <p className="text-xs text-rose-300">{error}</p>}

      {/* Key career numbers */}
      <div className="grid grid-cols-2 gap-2.5">
        <div className="rounded-xl border border-white/8 bg-white/[0.04] p-3">
          <p className="text-xs text-slate-300">Racha actual</p>
          <p className="mt-0.5 font-display text-3xl font-extrabold text-orange-400 tabular-nums">
            {profile.currentStreak}d
          </p>
        </div>
        <div className="rounded-xl border border-white/8 bg-white/[0.04] p-3">
          <p className="text-xs text-slate-300">Mejor racha</p>
          <p className="mt-0.5 font-display text-3xl font-extrabold text-white tabular-nums">
            {profile.bestStreak}d
          </p>
        </div>
        <div className="rounded-xl border border-white/8 bg-white/[0.04] p-3">
          <p className="text-xs text-slate-300">Mejor puntuación</p>
          <p className="mt-0.5 font-display text-3xl font-extrabold text-amber-300 tabular-nums">
            {formatScore(profile.bestScore)}
          </p>
        </div>
        <div className="rounded-xl border border-white/8 bg-white/[0.04] p-3">
          <p className="text-xs text-slate-300">Precisión global</p>
          <p className="mt-0.5 font-display text-3xl font-extrabold text-cyan-300 tabular-nums">
            {profile.overallAccuracy.toFixed(1)}%
          </p>
        </div>
      </div>

      <p className="text-center text-xs text-slate-300 tabular-nums">
        Desafíos completados: {profile.totalCompleted} · Histórico total: {formatScore(profile.totalHistoricalScore)} pts
      </p>

      {/* Progress toward next rank */}
      <div className="rounded-xl border border-white/10 bg-white/[0.04] p-3.5">
        <div className="flex items-center justify-between text-xs">
          <span className="font-semibold text-white">
            Progreso de rango
          </span>
          <span className="text-cyan-200 tabular-nums">
            {profile.rank.next
              ? `Faltan ${profile.rank.daysToNext}d para ${profile.rank.next.label}`
              : 'Rango máximo alcanzado'}
          </span>
        </div>
        <div className="mt-2 h-2.5 overflow-hidden rounded-full bg-black/35">
          <div
            className="h-full rounded-full transition-all duration-300"
            style={{
              width: `${profile.rank.progressPct}%`,
              backgroundColor: profile.rank.current.color,
            }}
          />
        </div>

        {/* All 6 ranks ladder */}
        <div className="mt-3.5 space-y-2 border-t border-white/8 pt-3">
          {RANK_TIERS.map((tier) => {
            const active = tier.id === profile.rank.current.id;
            const achieved = profile.bestStreak >= tier.minDays && tier.minDays > 0;
            return (
              <div
                key={tier.id}
                className={`flex items-center justify-between text-xs ${
                  active ? 'font-bold text-white' : achieved ? 'text-slate-200' : 'text-slate-400'
                }`}
              >
                <div className="flex items-center gap-2">
                  <RankEmblem rankId={tier.id} size={22} />
                  <span>{tier.label}</span>
                </div>
                <span className="tabular-nums">
                  {tier.maxDays
                    ? `${tier.minDays === 0 ? 1 : tier.minDays}–${tier.maxDays} días`
                    : `${tier.minDays}+ días`}
                </span>
              </div>
            );
          })}
        </div>
      </div>
    </div>
  );
}
