import { useState } from 'react';
import { Check, Heart, MessageCircle, Play } from 'lucide-react';
import { formatScore } from '../game/constants.ts';

interface ExtraLifeModalProps {
  score: number;
  catches: number;
  onClaimExtraLife: () => void;
  onDecline: () => void;
}

export function ExtraLifeModal({
  score,
  catches,
  onClaimExtraLife,
  onDecline,
}: ExtraLifeModalProps) {
  const [sharedFirst, setSharedFirst] = useState(false);
  const [sharedSecond, setSharedSecond] = useState(false);

  const shareUrl = typeof window !== 'undefined' ? window.location.origin : '';
  const msg1 = encodeURIComponent(
    `¡Estoy jugando Pesca en Golfo San Matías! ¿Puedes superar mis ${formatScore(score)} puntos (${catches} capturas)? ${shareUrl}`,
  );
  const msg2 = encodeURIComponent(
    `¡Probá este juego de pesca del Golfo San Matías! Intentá vencer al Tiburón y a la Gamba Musculosa. ${shareUrl}`,
  );

  const waLink1 = `https://api.whatsapp.com/send?text=${msg1}`;
  const waLink2 = `https://api.whatsapp.com/send?text=${msg2}`;

  const sharesDone = (sharedFirst ? 1 : 0) + (sharedSecond ? 1 : 0);
  const unlocked = sharedFirst && sharedSecond;

  return (
    <div
      className="pointer-events-auto absolute inset-0 z-50 flex items-center justify-center bg-[#02121a]/82 p-4 backdrop-blur-sm"
      onPointerDown={(e) => e.stopPropagation()}
    >
      <div className="w-full max-w-[350px] rounded-3xl border border-emerald-300/45 bg-gradient-to-b from-[#072a39]/98 to-[#041a24]/98 p-5 text-center text-slate-50 shadow-[0_0_50px_rgba(16,185,129,0.28)] animate-pop-in">
        {/* Hearts visual: 3 spent + 1 glowing emerald 4th life */}
        <div className="mx-auto flex items-center justify-center gap-2">
          <Heart className="h-6 w-6 fill-slate-700/70 text-slate-600" />
          <Heart className="h-6 w-6 fill-slate-700/70 text-slate-600" />
          <Heart className="h-6 w-6 fill-slate-700/70 text-slate-600" />
          <span className="text-lg font-extrabold text-emerald-300">+</span>
          <div className="relative flex h-11 w-11 items-center justify-center rounded-full border-2 border-emerald-300/80 bg-emerald-500/20 shadow-[0_0_18px_rgba(16,185,129,0.55)]">
            <Heart className="h-6 w-6 fill-emerald-400 text-emerald-200" />
          </div>
        </div>

        <h2 className="mt-3 font-display text-4xl font-extrabold leading-none tracking-tight text-white">
          ¡4.ª VIDA EXTRA!
        </h2>
        <p className="mt-2 text-xs leading-relaxed text-cyan-100/90">
          Para seguir pescando con tus <strong>{formatScore(score)} pts</strong>, envíalo por WhatsApp a <strong>2 personas o grupos</strong>.
        </p>

        {/* Progress counter bar */}
        <div className="mt-3.5 flex items-center justify-center gap-2">
          <span
            className={`h-2 w-16 rounded-full transition-colors ${
              sharedFirst ? 'bg-[#25D366]' : 'bg-white/15'
            }`}
          />
          <span
            className={`h-2 w-16 rounded-full transition-colors ${
              sharedSecond ? 'bg-[#25D366]' : 'bg-white/15'
            }`}
          />
          <span className="ml-1 text-xs font-bold text-emerald-300 tabular-nums">
            {sharesDone}/2
          </span>
        </div>

        {/* Step 1 & Step 2 native WhatsApp links (no window.open popup blocks!) */}
        <div className="mt-4 space-y-2.5">
          <a
            href={waLink1}
            target="_blank"
            rel="noopener noreferrer"
            onClick={() => setSharedFirst(true)}
            className={`flex h-12 w-full items-center justify-center gap-2 rounded-xl px-4 text-sm font-bold transition-all active:scale-[0.98] ${
              sharedFirst
                ? 'border border-emerald-400/55 bg-emerald-500/20 text-emerald-200'
                : 'bg-[#25D366] text-[#052e16] shadow-[0_6px_18px_rgba(37,211,102,0.35)] hover:brightness-105'
            }`}
          >
            {sharedFirst ? (
              <>
                <Check className="h-5 w-5" />
                Enviado 1/2 en WhatsApp
              </>
            ) : (
              <>
                <MessageCircle className="h-5 w-5" />
                Enviar a persona o grupo 1
              </>
            )}
          </a>

          <a
            href={sharedFirst ? waLink2 : undefined}
            target={sharedFirst ? '_blank' : undefined}
            rel={sharedFirst ? 'noopener noreferrer' : undefined}
            aria-disabled={!sharedFirst}
            onClick={(e) => {
              if (!sharedFirst) {
                e.preventDefault();
                return;
              }
              setSharedSecond(true);
            }}
            className={`flex h-12 w-full items-center justify-center gap-2 rounded-xl px-4 text-sm font-bold transition-all ${
              sharedSecond
                ? 'border border-emerald-400/55 bg-emerald-500/20 text-emerald-200'
                : sharedFirst
                  ? 'bg-[#25D366] text-[#052e16] shadow-[0_6px_18px_rgba(37,211,102,0.35)] hover:brightness-105 active:scale-[0.98]'
                  : 'cursor-not-allowed border border-white/10 bg-white/5 text-slate-400'
            }`}
          >
            {sharedSecond ? (
              <>
                <Check className="h-5 w-5" />
                Enviado 2/2 en WhatsApp
              </>
            ) : (
              <>
                <MessageCircle className="h-5 w-5" />
                Enviar a persona o grupo 2
              </>
            )}
          </a>
        </div>

        {/* Unlock CTA */}
        {unlocked && (
          <button
            type="button"
            onClick={onClaimExtraLife}
            className="mt-4 flex h-13 w-full items-center justify-center gap-2 rounded-xl bg-emerald-500 font-display text-2xl font-extrabold tracking-wide text-[#032414] shadow-[0_8px_24px_rgba(16,185,129,0.45)] transition-all hover:bg-emerald-400 active:scale-[0.98] cursor-pointer animate-pop-in"
          >
            <Play className="h-5 w-5 fill-current" />
            USAR 4.ª VIDA Y SEGUIR
          </button>
        )}

        <button
          type="button"
          onClick={onDecline}
          className="mt-3 w-full py-2 text-xs font-medium text-slate-300 transition-colors hover:text-white cursor-pointer"
        >
          Terminar partida
        </button>

        <p className="mt-1 text-[10px] leading-snug text-slate-400">
          Se abrirá WhatsApp en tu celular para que elijas 2 contactos o grupos; luego vuelve aquí.
        </p>
      </div>
    </div>
  );
}
