import { useCallback, useEffect, useRef, useState } from 'react';
import { onAuthStateChanged, type User } from 'firebase/auth';
import {
  BarChart3,
  History,
  Infinity as InfinityIcon,
  Play,
  Smartphone,
  Trophy,
  Volume2,
  VolumeX,
  X,
} from 'lucide-react';
import { CountdownClock } from './components/CountdownClock.tsx';
import { ExtraLifeModal } from './components/ExtraLifeModal.tsx';
import { GameHud } from './components/GameHud.tsx';
import { HistoryPanel } from './components/HistoryPanel.tsx';
import { LeaderboardPanel } from './components/LeaderboardPanel.tsx';
import { PreMatchModal } from './components/PreMatchModal.tsx';
import { ProfileBadgeAvatar } from './components/RankEmblem.tsx';
import { ResultsScreen, type DisplayResultData } from './components/ResultsScreen.tsx';
import { SharkAchievementBanner } from './components/SharkAchievementBanner.tsx';
import { StatsPanel } from './components/StatsPanel.tsx';
import { MAX_LIVES, formatScore, getArgentinaDateKey } from './game/constants.ts';
import {
  DailyFishingEngine,
  type EngineMatchResult,
  type HudSnapshot,
} from './game/engine.ts';
import { soundEngine } from './game/soundEngine.ts';
import { auth, authFetch, logOut, signInWithGoogle } from './lib/firebase.ts';
import type {
  CompleteMatchResponse,
  DailyInfoResponse,
  DashboardResponse,
} from './types/api.ts';

type ViewScreen = 'HOME' | 'PLAYING' | 'RESULTS';
type ModalTab = 'ranking' | 'history' | 'stats' | null;

const SHARK_BADGE_KEY = 'pesca_san_matias_shark_badge';

const INITIAL_HUD: HudSnapshot = {
  phase: 'IDLE',
  mode: 'official',
  devInfiniteLives: false,
  countdownValue: 0,
  remainingMs: 30000,
  score: 0,
  lives: MAX_LIVES,
  extraLifeActive: false,
  combo: 0,
  multiplier: 1,
  catches: 0,
  fishSinceLastBoss: 0,
  bossStage: 0,
  nextBossLabel: 'Pez Grande',
  nextBossTarget: 8,
  activeBoss: null,
  lastGrade: null,
  lastGradeSeq: 0,
  lostLifeSeq: 0,
  sharkAchievementSeq: 0,
};

export default function App() {
  const stageRef = useRef<HTMLDivElement | null>(null);
  const canvasRef = useRef<HTMLCanvasElement | null>(null);
  const engineRef = useRef<DailyFishingEngine | null>(null);
  const activeOfficialMatchIdRef = useRef<number | null>(null);

  const [screen, setScreen] = useState<ViewScreen>('HOME');
  const [modalTab, setModalTab] = useState<ModalTab>(null);
  const [showPreMatch, setShowPreMatch] = useState(false);

  const [hud, setHud] = useState<HudSnapshot>(INITIAL_HUD);
  const [resultData, setResultData] = useState<DisplayResultData | null>(null);
  const [isSavingMatch, setIsSavingMatch] = useState(false);
  const [saveError, setSaveError] = useState<string | null>(null);

  const [soundEnabled, setSoundEnabled] = useState(() => soundEngine.isSoundEnabled());
  const [vibrationEnabled, setVibrationEnabled] = useState(() =>
    soundEngine.isVibrationEnabled(),
  );
  // Developer toggle strictly for Practice Mode (easy to remove later)
  const [devInfiniteLives, setDevInfiniteLives] = useState(false);

  // Shark Hunter Achievement Badge (persisted across sessions)
  const [hasSharkBadge, setHasSharkBadge] = useState(() => {
    if (typeof window === 'undefined') return false;
    try {
      return window.localStorage.getItem(SHARK_BADGE_KEY) === 'true';
    } catch {
      return false;
    }
  });
  const [showSharkBanner, setShowSharkBanner] = useState(false);
  const lastSharkSeqRef = useRef(0);
  const sharkBannerTimerRef = useRef<number | null>(null);

  // Auth & server state
  const [fbUser, setFbUser] = useState<User | null>(null);
  const [authReady, setAuthReady] = useState(false);
  const [dailyInfo, setDailyInfo] = useState<DailyInfoResponse>({
    challengeDate: getArgentinaDateKey(),
    nextResetMs: 0,
    serverTimeMs: Date.now(),
    timezone: 'UTC-3',
  });
  const [dashboard, setDashboard] = useState<DashboardResponse | null>(null);
  const [isBusyAction, setIsBusyAction] = useState(false);
  const [preMatchError, setPreMatchError] = useState<string | null>(null);

  const loadDailyInfo = useCallback(async () => {
    try {
      const res = await fetch('/api/daily/info');
      if (res.ok) {
        const json = (await res.json()) as DailyInfoResponse;
        setDailyInfo(json);
      }
    } catch {
      // Keep client UTC-3 calculation
    }
  }, []);

  const loadDashboard = useCallback(async () => {
    try {
      const res = await authFetch('/api/me');
      if (res.ok) {
        const json = (await res.json()) as DashboardResponse;
        setDashboard(json);
      }
    } catch {
      // Ignore transient error
    }
  }, []);

  // Auth subscription
  useEffect(() => {
    loadDailyInfo();
    const unsub = onAuthStateChanged(auth, (user) => {
      setFbUser(user);
      setAuthReady(true);
      if (user) {
        loadDashboard();
      } else {
        setDashboard(null);
      }
    });
    return () => unsub();
  }, [loadDailyInfo, loadDashboard]);

  // Handle authoritative match end
  const handleMatchEnd = useCallback(
    async (outcome: EngineMatchResult) => {
      const baseResult: DisplayResultData = {
        isOfficial: outcome.mode === 'official',
        capturedShark: outcome.capturedShark,
        ...outcome.stats,
      };
      if (outcome.capturedShark) {
        setHasSharkBadge(true);
        try {
          window.localStorage.setItem(SHARK_BADGE_KEY, 'true');
        } catch {
          // Ignore storage error
        }
      }
      setResultData(baseResult);
      setSaveError(null);
      setScreen('RESULTS');

      if (outcome.mode === 'official' && activeOfficialMatchIdRef.current) {
        const matchId = activeOfficialMatchIdRef.current;
        activeOfficialMatchIdRef.current = null;
        setIsSavingMatch(true);
        try {
          const res = await authFetch('/api/match/complete', {
            method: 'POST',
            body: JSON.stringify({
              matchId,
              events: outcome.events,
              clientDurationMs: outcome.stats.durationMs,
              extraLifeUsed: outcome.extraLifeUsed,
            }),
          });
          const payload = (await res.json()) as CompleteMatchResponse & { error?: string };
          if (!res.ok) {
            throw new Error(payload.error || 'No se pudo validar tu puntuación.');
          }
          setResultData({
            isOfficial: true,
            score: payload.score,
            catches: payload.catches,
            perfects: payload.perfects,
            excellents: payload.excellents,
            goods: payload.goods,
            misses: payload.misses,
            opportunities: payload.opportunities,
            livesLeft: payload.livesLeft,
            maxCombo: payload.maxCombo,
            accuracyPct: payload.accuracyPct,
            durationMs: payload.durationMs,
            rankPosition: payload.rankPosition,
            totalPlayersToday: payload.totalPlayersToday,
            previousBestScore: payload.previousBestScore,
            personalBestDelta: payload.personalBestDelta,
            isNewPersonalBest: payload.isNewPersonalBest,
            newStreak: payload.newStreak,
            rank: payload.rank,
            rankUnlocked: payload.rankUnlocked,
            capturedShark: outcome.capturedShark,
          });
          await loadDashboard();
        } catch (err) {
          setSaveError(
            err instanceof Error
              ? err.message
              : 'Error de conexión al validar la partida.',
          );
        } finally {
          setIsSavingMatch(false);
        }
      }
    },
    [loadDashboard],
  );

  const matchEndRef = useRef(handleMatchEnd);
  matchEndRef.current = handleMatchEnd;

  // Boot HTML5 Canvas Engine once
  useEffect(() => {
    const canvas = canvasRef.current;
    if (!canvas) return;
    const engine = new DailyFishingEngine(canvas, {
      onHudUpdate: (snapshot) => setHud(snapshot),
      onMatchEnd: (res) => matchEndRef.current(res),
    });
    engineRef.current = engine;
    engine.startLoop();

    const handleResize = () => engine.resize();
    window.addEventListener('resize', handleResize);
    window.addEventListener('orientationchange', handleResize);

    let observer: ResizeObserver | null = null;
    if (stageRef.current && typeof ResizeObserver !== 'undefined') {
      observer = new ResizeObserver(() => engine.resize());
      observer.observe(stageRef.current);
    }

    return () => {
      observer?.disconnect();
      window.removeEventListener('resize', handleResize);
      window.removeEventListener('orientationchange', handleResize);
      engine.destroy();
      engineRef.current = null;
      if (sharkBannerTimerRef.current !== null) {
        window.clearTimeout(sharkBannerTimerRef.current);
      }
    };
  }, []);

  // Trigger Super Achievement Banner & unlock Shark Profile Icon live during gameplay
  useEffect(() => {
    if (hud.sharkAchievementSeq > lastSharkSeqRef.current) {
      lastSharkSeqRef.current = hud.sharkAchievementSeq;
      setHasSharkBadge(true);
      try {
        window.localStorage.setItem(SHARK_BADGE_KEY, 'true');
      } catch {
        // Ignore storage error
      }
      setShowSharkBanner(true);
      if (sharkBannerTimerRef.current !== null) {
        window.clearTimeout(sharkBannerTimerRef.current);
      }
      sharkBannerTimerRef.current = window.setTimeout(() => {
        setShowSharkBanner(false);
        sharkBannerTimerRef.current = null;
      }, 4600);
    }
  }, [hud.sharkAchievementSeq]);

  // Keyboard support on desktop (Space / Enter to capture)
  useEffect(() => {
    if (screen !== 'PLAYING') return;
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.code === 'Space' || e.code === 'Enter') {
        e.preventDefault();
        engineRef.current?.triggerCapture();
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [screen]);

  const handleCanvasPointerDown = (e: React.PointerEvent<HTMLCanvasElement>) => {
    soundEngine.unlock();
    if (screen === 'PLAYING') {
      e.preventDefault();
      engineRef.current?.triggerCapture();
    }
  };

  const toggleSound = () => {
    const next = !soundEnabled;
    setSoundEnabled(next);
    soundEngine.setSoundEnabled(next);
  };

  const toggleVibration = () => {
    const next = !vibrationEnabled;
    setVibrationEnabled(next);
    soundEngine.setVibrationEnabled(next);
    if (next) soundEngine.vibrate(18);
  };

  const handleSignIn = async () => {
    soundEngine.unlock();
    setPreMatchError(null);
    setIsBusyAction(true);
    try {
      await signInWithGoogle();
    } catch {
      setPreMatchError('No se pudo completar el inicio de sesión.');
    } finally {
      setIsBusyAction(false);
    }
  };

  const handleSignOut = async () => {
    await logOut();
    setDashboard(null);
    setModalTab(null);
  };

  const handleUpdateName = async (displayName: string) => {
    const res = await authFetch('/api/me/profile', {
      method: 'PATCH',
      body: JSON.stringify({ displayName }),
    });
    const json = (await res.json()) as { error?: string };
    if (!res.ok) {
      throw new Error(json.error || 'No se pudo actualizar el nombre.');
    }
    await loadDashboard();
  };

  const startPracticeMode = () => {
    soundEngine.unlock();
    setShowPreMatch(false);
    setModalTab(null);
    setPreMatchError(null);
    activeOfficialMatchIdRef.current = null;
    setScreen('PLAYING');
    const practiceSeed = `practice-${Date.now()}-${Math.floor(Math.random() * 99999)}`;
    engineRef.current?.startMatch('practice', practiceSeed, {
      devInfiniteLives,
    });
  };

  const startOfficialMode = async () => {
    soundEngine.unlock();
    setPreMatchError(null);
    setIsBusyAction(true);
    try {
      const res = await authFetch('/api/match/start', { method: 'POST' });
      const json = (await res.json()) as {
        matchId?: number;
        challengeDate?: string;
        error?: string;
      };
      if (!res.ok || !json.matchId || !json.challengeDate) {
        setPreMatchError(json.error || 'No se pudo iniciar el desafío oficial.');
        await loadDashboard();
        return;
      }
      activeOfficialMatchIdRef.current = json.matchId;
      setShowPreMatch(false);
      setModalTab(null);
      setScreen('PLAYING');
      engineRef.current?.startMatch('official', json.challengeDate);
    } catch {
      setPreMatchError('Error de conexión al iniciar la partida oficial.');
    } finally {
      setIsBusyAction(false);
    }
  };

  const handlePlayPrimary = () => {
    soundEngine.unlock();
    setPreMatchError(null);
    if (dashboard?.todayStatus === 'COMPLETED' && dashboard.todayMatch) {
      const m = dashboard.todayMatch;
      setResultData({
        isOfficial: true,
        score: m.score,
        catches: m.catches,
        perfects: m.perfects,
        excellents: m.excellents,
        goods: m.goods,
        misses: m.misses,
        opportunities: m.opportunities,
        livesLeft: m.livesLeft,
        maxCombo: m.maxCombo,
        accuracyPct: m.accuracyPct,
        durationMs: m.durationMs,
        rankPosition: m.rankPosition,
        previousBestScore: dashboard.profile.bestScore,
        personalBestDelta: m.score - dashboard.profile.bestScore,
        isNewPersonalBest: false,
        newStreak: dashboard.profile.currentStreak,
        rank: dashboard.profile.rank,
        rankUnlocked: false,
      });
      setScreen('RESULTS');
      return;
    }
    setShowPreMatch(true);
  };

  const goHome = () => {
    setScreen('HOME');
    setSaveError(null);
    engineRef.current?.returnToIdle();
  };

  const todayCompleted = dashboard?.todayStatus === 'COMPLETED';
  const todayInProgress = dashboard?.todayStatus === 'IN_PROGRESS';
  const activeRank = dashboard?.profile.rank.current;

  return (
    <div className="flex h-dvh w-screen items-center justify-center overflow-hidden bg-[#041b25] sm:p-3">
      {/* Strict 100% vertical mobile stage (edge-to-edge on phones, centered 9:19 frame on wide screens) */}
      <div
        ref={stageRef}
        className="relative h-full w-full overflow-hidden bg-[#082f3f] sm:max-h-[900px] sm:max-w-[430px] sm:rounded-[32px] sm:border sm:border-cyan-200/20 sm:shadow-[0_24px_80px_rgba(0,0,0,0.65)]"
      >
        {/* Full-stage 60 FPS Voronoi caustic ocean + top-down orange trawlers */}
        <canvas
          ref={canvasRef}
          onPointerDown={handleCanvasPointerDown}
          className={`absolute inset-0 h-full w-full ${
            screen === 'PLAYING' ? 'touch-none cursor-crosshair' : 'touch-manipulation cursor-default'
          }`}
        />

        {/* HOME SCREEN */}
        {screen === 'HOME' && (
          <div className="pointer-events-none absolute inset-0 z-10 flex flex-col justify-between safe-top safe-bottom px-4">
            {/* Compact Top Bar */}
            <header className="pointer-events-auto flex w-full items-center justify-between pt-1">
              <button
                type="button"
                onClick={() => setModalTab('stats')}
                className="flex items-center gap-2.5 rounded-xl border border-white/15 bg-[#051f2a]/76 px-3 py-1.5 backdrop-blur-sm transition-colors hover:bg-[#082c3b]/85 cursor-pointer"
              >
                <ProfileBadgeAvatar
                  rankId={activeRank?.id ?? 'NOVATO'}
                  photoUrl={dashboard?.profile.photoUrl}
                  hasSharkBadge={hasSharkBadge}
                  size={28}
                />
                <div className="text-left leading-tight">
                  <p className="max-w-[130px] truncate text-xs font-bold text-white">
                    {dashboard?.profile.displayName ?? (authReady && !fbUser ? 'Invitado' : 'Jugador')}
                  </p>
                  <p className="text-[11px] text-cyan-200/80">
                    {activeRank ? activeRank.label : 'Sin sesión'}
                  </p>
                </div>
              </button>

              <div className="flex items-center gap-2">
                <button
                  type="button"
                  onClick={toggleSound}
                  aria-label={soundEnabled ? 'Silenciar sonido' : 'Activar sonido'}
                  title={soundEnabled ? 'Sonido activado' : 'Sonido desactivado'}
                  className={`flex h-11 w-11 items-center justify-center rounded-xl border backdrop-blur-sm transition-colors cursor-pointer ${
                    soundEnabled
                      ? 'border-white/15 bg-[#051f2a]/76 text-cyan-100 hover:bg-[#082c3b]/85'
                      : 'border-white/10 bg-[#051f2a]/45 text-slate-400'
                  }`}
                >
                  {soundEnabled ? <Volume2 className="h-5 w-5" /> : <VolumeX className="h-5 w-5" />}
                </button>
                <button
                  type="button"
                  onClick={toggleVibration}
                  aria-label={vibrationEnabled ? 'Desactivar vibración' : 'Activar vibración'}
                  title={vibrationEnabled ? 'Vibración activada' : 'Vibración desactivada'}
                  className={`flex h-11 w-11 items-center justify-center rounded-xl border backdrop-blur-sm transition-colors cursor-pointer ${
                    vibrationEnabled
                      ? 'border-white/15 bg-[#051f2a]/76 text-cyan-100 hover:bg-[#082c3b]/85'
                      : 'border-white/10 bg-[#051f2a]/45 text-slate-400'
                  }`}
                >
                  <Smartphone className="h-5 w-5" />
                </button>
              </div>
            </header>

            {/* Center Title framing the slowly spinning live ring */}
            <div className="mb-auto mt-[14%] flex flex-col items-center text-center px-2">
              <p className="font-display text-lg font-bold uppercase tracking-[0.22em] text-cyan-200 drop-shadow-[0_2px_8px_rgba(0,0,0,0.85)]">
                Pesca en
              </p>
              <h1 className="font-display text-[54px] font-extrabold leading-[0.9] tracking-tight text-white drop-shadow-[0_6px_22px_rgba(2,20,30,0.92)]">
                GOLFO
                <br />
                <span className="text-amber-300">SAN MATÍAS</span>
              </h1>
              <p className="mt-2.5 text-xs font-medium tracking-wide text-cyan-100/92 drop-shadow-[0_2px_8px_rgba(0,0,0,0.8)]">
                Desafío diario {dailyInfo.challengeDate} · 30s · 3 vidas
              </p>
            </div>

            {/* Bottom Thumb Command Zone */}
            <div className="pointer-events-auto w-full space-y-2.5 pb-1">
              {/* Unboxed Metrics Strip */}
              <div className="flex items-center justify-around rounded-2xl border border-white/15 bg-[#051f2a]/80 px-3 py-2.5 backdrop-blur-md">
                <div className="text-center">
                  <p className="font-display text-2xl font-extrabold leading-none text-orange-400 tabular-nums">
                    {dashboard?.profile.currentStreak ?? 0}d
                  </p>
                  <p className="mt-1 text-[10px] font-medium text-slate-300">Racha</p>
                </div>
                <div className="h-7 w-px bg-white/12" aria-hidden="true" />
                <div className="text-center">
                  <p className="font-display text-2xl font-extrabold leading-none text-amber-300 tabular-nums">
                    {formatScore(dashboard?.profile.bestScore ?? 0)}
                  </p>
                  <p className="mt-1 text-[10px] font-medium text-slate-300">Récord</p>
                </div>
                <div className="h-7 w-px bg-white/12" aria-hidden="true" />
                <div className="text-center">
                  <p className="font-display text-2xl font-extrabold leading-none text-cyan-200 tabular-nums">
                    <CountdownClock targetMs={dailyInfo.nextResetMs || undefined} />
                  </p>
                  <p className="mt-1 text-[10px] font-medium text-slate-300">Próximo</p>
                </div>
              </div>

              {/* Primary CTA (thumb-friendly 56px height) */}
              <button
                type="button"
                onClick={handlePlayPrimary}
                className="flex h-14 w-full items-center justify-center gap-2.5 rounded-2xl bg-orange-500 font-display text-2xl font-extrabold tracking-wide text-white shadow-[0_8px_28px_rgba(234,88,12,0.45)] transition-all hover:bg-orange-400 active:scale-[0.98] cursor-pointer"
              >
                <Play className="h-6 w-6 fill-current" />
                {todayCompleted
                  ? 'VER RESULTADO DE HOY'
                  : todayInProgress
                    ? 'DESAFÍO EN CURSO'
                    : 'JUGAR'}
              </button>

              <div className="grid grid-cols-[1fr_auto] gap-2">
                <button
                  type="button"
                  onClick={startPracticeMode}
                  className="h-12 w-full rounded-xl border border-white/18 bg-[#051f2a]/72 text-sm font-semibold text-cyan-100 backdrop-blur-sm transition-colors hover:bg-[#082d3d]/85 cursor-pointer"
                >
                  Modo práctica
                </button>
                <button
                  type="button"
                  onClick={() => setDevInfiniteLives((prev) => !prev)}
                  title="Vidas y tiempo infinitos solo en modo práctica (Dev)"
                  aria-pressed={devInfiniteLives}
                  className={`flex h-12 items-center gap-1.5 rounded-xl border px-3 text-xs font-bold backdrop-blur-sm transition-colors cursor-pointer whitespace-nowrap ${
                    devInfiniteLives
                      ? 'border-amber-300/70 bg-amber-400/25 text-amber-200'
                      : 'border-white/15 bg-[#051f2a]/72 text-slate-300 hover:bg-[#082d3d]/85'
                  }`}
                >
                  <InfinityIcon className="h-4 w-4" />
                  <span>Dev {devInfiniteLives ? 'ON' : 'OFF'}</span>
                </button>
              </div>

              {/* Bottom 3-tab Navigation */}
              <nav className="grid grid-cols-3 gap-2 pt-0.5">
                <button
                  type="button"
                  onClick={() => setModalTab('ranking')}
                  className="flex h-12 items-center justify-center gap-1.5 rounded-xl border border-white/12 bg-[#051f2a]/70 text-xs font-semibold text-slate-100 backdrop-blur-sm transition-colors hover:bg-[#082d3d]/85 cursor-pointer"
                >
                  <Trophy className="h-4 w-4 text-amber-300" />
                  Ranking
                </button>
                <button
                  type="button"
                  onClick={() => setModalTab('history')}
                  className="flex h-12 items-center justify-center gap-1.5 rounded-xl border border-white/12 bg-[#051f2a]/70 text-xs font-semibold text-slate-100 backdrop-blur-sm transition-colors hover:bg-[#082d3d]/85 cursor-pointer"
                >
                  <History className="h-4 w-4 text-cyan-300" />
                  Historial
                </button>
                <button
                  type="button"
                  onClick={() => setModalTab('stats')}
                  className="flex h-12 items-center justify-center gap-1.5 rounded-xl border border-white/12 bg-[#051f2a]/70 text-xs font-semibold text-slate-100 backdrop-blur-sm transition-colors hover:bg-[#082d3d]/85 cursor-pointer"
                >
                  <BarChart3 className="h-4 w-4 text-orange-300" />
                  Stats
                </button>
              </nav>
            </div>
          </div>
        )}

        {/* ACTIVE GAME HUD */}
        {screen === 'PLAYING' && (
          <>
            <GameHud
              hud={hud}
              onExitPractice={() => engineRef.current?.stopAndExit()}
            />
            <SharkAchievementBanner visible={showSharkBanner} />
            {hud.phase === 'REVIVE_OFFER' && (
              <ExtraLifeModal
                score={hud.score}
                catches={hud.catches}
                onClaimExtraLife={() => engineRef.current?.grantExtraLife()}
                onDecline={() => engineRef.current?.declineExtraLife()}
              />
            )}
          </>
        )}

        {/* PRE-MATCH OFFICIAL GATE */}
        {showPreMatch && (
          <PreMatchModal
            challengeDate={dailyInfo.challengeDate}
            isSignedIn={Boolean(fbUser)}
            isBusy={isBusyAction}
            error={preMatchError}
            onConfirmStart={startOfficialMode}
            onSignIn={handleSignIn}
            onPracticeInstead={startPracticeMode}
            onClose={() => setShowPreMatch(false)}
          />
        )}

        {/* RESULTS OVERLAY */}
        {screen === 'RESULTS' && resultData && (
          <ResultsScreen
            data={resultData}
            isSaving={isSavingMatch}
            saveError={saveError}
            onViewRanking={() => {
              goHome();
              setModalTab('ranking');
            }}
            onPractice={startPracticeMode}
            onHome={goHome}
          />
        )}

        {/* DRAWER MODAL FOR RANKING / HISTORY / STATS */}
        {modalTab && screen === 'HOME' && (
          <div className="absolute inset-0 z-40 flex items-center justify-center bg-[#02121a]/74 p-3.5 backdrop-blur-sm">
            <div className="flex h-[84%] w-full flex-col rounded-2xl border border-cyan-100/20 bg-[#062431]/95 p-4 text-slate-50 shadow-2xl animate-float-up">
              <div className="mb-3.5 flex items-center justify-between">
                <h2 className="font-display text-3xl font-extrabold tracking-tight text-white">
                  {modalTab === 'ranking'
                    ? 'Ranking competitivo'
                    : modalTab === 'history'
                      ? 'Historial diario'
                      : 'Perfil y estadísticas'}
                </h2>
                <button
                  type="button"
                  onClick={() => setModalTab(null)}
                  className="flex h-10 w-10 items-center justify-center rounded-lg border border-white/10 text-slate-300 transition-colors hover:bg-white/10 hover:text-white cursor-pointer"
                  aria-label="Cerrar"
                >
                  <X className="h-5 w-5" />
                </button>
              </div>

              <div className="min-h-0 flex-1">
                {modalTab === 'ranking' && <LeaderboardPanel isSignedIn={Boolean(fbUser)} />}
                {modalTab === 'history' && (
                  <HistoryPanel
                    isSignedIn={Boolean(fbUser)}
                    history={dashboard?.history ?? []}
                    onSignIn={handleSignIn}
                  />
                )}
                {modalTab === 'stats' && (
                  <StatsPanel
                    isSignedIn={Boolean(fbUser)}
                    profile={dashboard?.profile ?? null}
                    hasSharkBadge={hasSharkBadge}
                    onSignIn={handleSignIn}
                    onSignOut={handleSignOut}
                    onUpdateName={handleUpdateName}
                  />
                )}
              </div>
            </div>
          </div>
        )}
      </div>
    </div>
  );
}
