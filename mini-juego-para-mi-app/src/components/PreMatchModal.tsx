import { AlertCircle, Clock, Heart, Play, ShieldCheck, X } from 'lucide-react';

interface PreMatchModalProps {
  challengeDate: string;
  isSignedIn: boolean;
  isBusy: boolean;
  error: string | null;
  onConfirmStart: () => void;
  onSignIn: () => void;
  onPracticeInstead: () => void;
  onClose: () => void;
}

export function PreMatchModal({
  challengeDate,
  isSignedIn,
  isBusy,
  error,
  onConfirmStart,
  onSignIn,
  onPracticeInstead,
  onClose,
}: PreMatchModalProps) {
  return (
    <div className="absolute inset-0 z-40 flex items-center justify-center bg-[#02121a]/76 p-4 backdrop-blur-sm">
      <div className="w-full max-w-sm rounded-2xl border border-cyan-100/20 bg-[#062431]/95 p-6 text-slate-50 shadow-2xl animate-float-up">
        <div className="flex items-start justify-between gap-4">
          <div>
            <p className="text-xs font-medium text-cyan-300">
              Desafío oficial · {challengeDate}
            </p>
            <h2 className="mt-1 font-display text-3xl font-extrabold leading-tight tracking-tight text-white">
              Listo para pescar
            </h2>
          </div>
          <button
            type="button"
            onClick={onClose}
            className="flex h-9 w-9 shrink-0 items-center justify-center rounded-lg border border-white/10 text-slate-300 transition-colors hover:bg-white/10 hover:text-white cursor-pointer"
            aria-label="Cerrar"
          >
            <X className="h-5 w-5" />
          </button>
        </div>

        <div className="mt-5 grid grid-cols-2 gap-3 border-y border-white/10 py-4 text-sm">
          <div className="flex items-center gap-2.5">
            <Clock className="h-5 w-5 shrink-0 text-amber-300" />
            <div>
              <p className="font-semibold text-white">30 segundos</p>
              <p className="text-xs text-slate-300">Velocidad creciente</p>
            </div>
          </div>
          <div className="flex items-center gap-2.5">
            <Heart className="h-5 w-5 shrink-0 fill-rose-500 text-rose-400" />
            <div>
              <p className="font-semibold text-white">3 vidas</p>
              <p className="text-xs text-slate-300">Un fallo resta una</p>
            </div>
          </div>
        </div>

        <div className="mt-4 flex items-start gap-2.5 rounded-xl bg-amber-500/12 p-3 text-xs leading-relaxed text-amber-100">
          <ShieldCheck className="mt-0.5 h-4 w-4 shrink-0 text-amber-300" />
          <p>
            Solo tienes <strong>una oportunidad oficial por día</strong>. Una vez iniciada, no se puede reiniciar y el resultado validado será definitivo.
          </p>
        </div>

        {error && (
          <div className="mt-3 flex items-center gap-2 rounded-lg bg-rose-500/20 px-3 py-2 text-xs text-rose-200">
            <AlertCircle className="h-4 w-4 shrink-0" />
            <span>{error}</span>
          </div>
        )}

        <div className="mt-5 flex flex-col gap-2.5">
          {isSignedIn ? (
            <button
              type="button"
              disabled={isBusy}
              onClick={onConfirmStart}
              className="flex h-12 w-full items-center justify-center gap-2 rounded-xl bg-orange-500 px-5 font-display text-xl font-extrabold tracking-wide text-white shadow-lg shadow-orange-950/40 transition-colors hover:bg-orange-400 disabled:opacity-60 cursor-pointer"
            >
              <Play className="h-5 w-5 fill-current" />
              {isBusy ? 'Iniciando...' : 'COMENZAR DESAFÍO'}
            </button>
          ) : (
            <button
              type="button"
              disabled={isBusy}
              onClick={onSignIn}
              className="flex h-12 w-full items-center justify-center gap-2 rounded-xl bg-orange-500 px-5 text-sm font-bold text-white shadow-lg shadow-orange-950/40 transition-colors hover:bg-orange-400 disabled:opacity-60 cursor-pointer"
            >
              {isBusy ? 'Conectando...' : 'Iniciar sesión con Google y jugar'}
            </button>
          )}

          <button
            type="button"
            disabled={isBusy}
            onClick={onPracticeInstead}
            className="h-11 w-full rounded-xl border border-white/15 bg-white/5 px-4 text-sm font-medium text-cyan-100 transition-colors hover:bg-white/10 cursor-pointer"
          >
            Probar primero en modo práctica
          </button>
        </div>
      </div>
    </div>
  );
}
