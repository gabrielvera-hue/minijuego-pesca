import type { RankId } from '../game/ranks.ts';

interface RankEmblemProps {
  rankId: RankId | string;
  size?: number;
  className?: string;
}

const EMBLEM_COLORS: Record<string, { primary: string; dark: string; accent: string }> = {
  NOVATO: { primary: '#94a3b8', dark: '#334155', accent: '#e2e8f0' },
  BRONCE: { primary: '#d97706', dark: '#78350f', accent: '#fde68a' },
  PLATA: { primary: '#e2e8f0', dark: '#475569', accent: '#ffffff' },
  ORO: { primary: '#facc15', dark: '#854d0e', accent: '#fef9c3' },
  DIAMANTE: { primary: '#38bdf8', dark: '#0c4a6e', accent: '#e0f2fe' },
  LEYENDA: { primary: '#f97316', dark: '#7c2d12', accent: '#ffedd5' },
};

export function RankEmblem({ rankId, size = 28, className = '' }: RankEmblemProps) {
  const colors = EMBLEM_COLORS[rankId] ?? EMBLEM_COLORS.NOVATO;

  return (
    <svg
      width={size}
      height={size}
      viewBox="0 0 36 36"
      fill="none"
      className={className}
      aria-label={`Insignia ${rankId}`}
    >
      {/* Outer nautical shield / medallion */}
      {rankId === 'LEYENDA' || rankId === 'DIAMANTE' ? (
        <path
          d="M18 2L31 11L27 27L18 34L9 27L5 11L18 2Z"
          fill={colors.dark}
          stroke={colors.primary}
          strokeWidth="2.4"
          strokeLinejoin="round"
        />
      ) : (
        <path
          d="M18 3L30 8V18C30 25 24.8 30.2 18 33C11.2 30.2 6 25 6 18V8L18 3Z"
          fill={colors.dark}
          stroke={colors.primary}
          strokeWidth="2.4"
          strokeLinejoin="round"
        />
      )}

      {/* Inner geometric symbol by tier */}
      {rankId === 'NOVATO' && (
        <circle cx="18" cy="17.5" r="5" fill={colors.accent} fillOpacity="0.9" />
      )}
      {rankId === 'BRONCE' && (
        <path
          d="M18 11L23 20H13L18 11Z"
          fill={colors.accent}
          stroke={colors.primary}
          strokeWidth="1"
        />
      )}
      {rankId === 'PLATA' && (
        <path
          d="M18 10L24 17.5L18 25L12 17.5L18 10Z"
          fill={colors.accent}
        />
      )}
      {rankId === 'ORO' && (
        <path
          d="M18 9.5L20.6 14.8L26.4 15.6L22.2 19.7L23.2 25.5L18 22.7L12.8 25.5L13.8 19.7L9.6 15.6L15.4 14.8L18 9.5Z"
          fill={colors.accent}
        />
      )}
      {rankId === 'DIAMANTE' && (
        <>
          <path d="M18 8.5L25.5 17L18 26.5L10.5 17L18 8.5Z" fill={colors.primary} />
          <path d="M18 11L22.2 17L18 23.2L13.8 17L18 11Z" fill={colors.accent} />
        </>
      )}
      {rankId === 'LEYENDA' && (
        <path
          d="M10.5 22L12.2 13L16 17L18 10.5L20 17L23.8 13L25.5 22H10.5Z"
          fill={colors.accent}
          stroke={colors.primary}
          strokeWidth="1"
          strokeLinejoin="round"
        />
      )}
    </svg>
  );
}

interface ProfileBadgeAvatarProps {
  rankId: RankId | string;
  photoUrl?: string | null;
  hasSharkBadge?: boolean;
  size?: number;
  className?: string;
}

/**
 * Displays either the player's Google photo or their RankEmblem.
 * When `hasSharkBadge` is true (player captured the Tiburón!), wraps the icon
 * in a glowing golden/cyan trophy ring topped with a crisp shark-fin emblem.
 */
export function ProfileBadgeAvatar({
  rankId,
  photoUrl,
  hasSharkBadge = false,
  size = 32,
  className = '',
}: ProfileBadgeAvatarProps) {
  const inner = photoUrl ? (
    <img
      src={photoUrl}
      alt="Perfil"
      style={{ width: size, height: size }}
      className="rounded-full object-cover"
      referrerPolicy="no-referrer"
    />
  ) : (
    <RankEmblem rankId={rankId} size={size} />
  );

  if (!hasSharkBadge) {
    return <div className={`relative inline-flex shrink-0 items-center justify-center ${className}`}>{inner}</div>;
  }

  return (
    <div
      className={`relative inline-flex shrink-0 items-center justify-center rounded-full p-[3px] ${className}`}
      style={{
        background: 'linear-gradient(135deg, #fde047 0%, #38bdf8 50%, #fb9236 100%)',
        boxShadow: '0 0 12px rgba(250, 204, 21, 0.55)',
      }}
      title="Cazador del Tiburón"
      aria-label="Insignia Cazador del Tiburón desbloqueada"
    >
      <div className="flex items-center justify-center rounded-full bg-[#051f2a] p-[1.5px]">
        {inner}
      </div>
      {/* Tiny crisp golden shark-fin badge crest at top-right */}
      <svg
        width={Math.max(15, Math.round(size * 0.44))}
        height={Math.max(15, Math.round(size * 0.44))}
        viewBox="0 0 24 24"
        className="absolute -right-1.5 -top-1.5 drop-shadow-[0_1px_4px_rgba(0,0,0,0.85)]"
        aria-hidden="true"
      >
        <circle cx="12" cy="12" r="11" fill="#062838" stroke="#fde047" strokeWidth="2.2" />
        <path
          d="M7 16.5C8.5 11.2 11.8 6.8 16.2 6.2C14.8 9.2 14.9 12.6 17 16.5H7Z"
          fill="#38bdf8"
          stroke="#e0f2fe"
          strokeWidth="1.2"
          strokeLinejoin="round"
        />
      </svg>
    </div>
  );
}

