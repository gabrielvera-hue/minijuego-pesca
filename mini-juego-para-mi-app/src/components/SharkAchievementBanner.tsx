import { Award } from 'lucide-react';

interface SharkAchievementBannerProps {
  visible: boolean;
}

export function SharkAchievementBanner({ visible }: SharkAchievementBannerProps) {
  if (!visible) return null;

  return (
    <div className="pointer-events-none absolute inset-x-0 top-[18%] z-40 flex flex-col items-center px-4 animate-pop-in">
      <div className="relative flex w-full max-w-[330px] flex-col items-center overflow-hidden rounded-3xl border-2 border-amber-300/90 bg-gradient-to-b from-[#0a3347]/95 via-[#062231]/96 to-[#041822]/98 px-5 py-4 text-center shadow-[0_0_55px_rgba(250,204,21,0.45)]">
        {/* Subtle glowing radial backdrop */}
        <div
          className="pointer-events-none absolute -top-12 h-40 w-40 rounded-full bg-amber-300/25 blur-2xl"
          aria-hidden="true"
        />

        {/* Shark Crest Medallion */}
        <div className="relative mb-2 flex h-20 w-20 items-center justify-center rounded-full border-[3px] border-amber-300 bg-gradient-to-br from-cyan-500/40 via-[#083044] to-amber-500/30 shadow-[0_0_24px_rgba(250,204,21,0.55)]">
          <img
            src="/assets/aistudio/Tibur_n_saltando_entre_salpicaduras_033d1771.png"
            alt="Tiburón capturado"
            className="h-16 w-16 object-contain drop-shadow-[0_3px_8px_rgba(0,0,0,0.65)]"
          />
          <span className="absolute -bottom-1 -right-1 flex h-7 w-7 items-center justify-center rounded-full border-2 border-amber-100 bg-amber-400 text-[#051e29] shadow-md">
            <Award className="h-4 w-4" />
          </span>
        </div>

        <p className="relative text-[11px] font-bold uppercase tracking-[0.2em] text-amber-300">
          ¡Super logro desbloqueado!
        </p>
        <h3 className="relative mt-0.5 font-display text-3xl font-extrabold leading-none tracking-tight text-white drop-shadow">
          CAZADOR DEL TIBURÓN
        </h3>
        <p className="relative mt-1.5 text-xs font-medium text-cyan-100/90">
          Icono de Tiburón añadido a tu perfil
        </p>
      </div>
    </div>
  );
}
