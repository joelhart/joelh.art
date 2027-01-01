import type { PortraitSpec } from '../types/case';

interface PortraitSvgProps {
  spec: PortraitSpec;
  name: string;
  size?: number;
  className?: string;
}

/**
 * Procedural chiaroscuro noir silhouette portrait rendered purely in inline SVG.
 * Uses split desk-lamp lighting driven deterministically by each character's PortraitSpec.
 */
export function PortraitSvg({ spec, name, size = 72, className = '' }: PortraitSvgProps) {
  const uid = `mf_p_${name.replace(/[^a-z0-9]/gi, '').toLowerCase()}_${spec.hairStyle}_${spec.hat}_${spec.lightingSide}`;
  const isLeft = spec.lightingSide === 'left';

  const jawPath =
    spec.jaw === 'angular'
      ? 'M30 42 C30 28 70 28 70 42 L67 62 L50 74 L33 62 Z'
      : spec.jaw === 'broad'
        ? 'M27 42 C27 26 73 26 73 42 L70 64 C66 72 34 72 30 64 Z'
        : spec.jaw === 'narrow'
          ? 'M33 42 C33 27 67 27 67 42 L63 63 C60 72 40 72 37 63 Z'
          : 'M30 43 C30 27 70 27 70 43 L68 60 C64 73 36 73 32 60 Z';

  return (
    <svg
      width={size}
      height={size}
      viewBox="0 0 100 100"
      role="img"
      aria-label={`Portrait of ${name}`}
      className={`shrink-0 rounded-sm bg-[#120f0c] border border-[#3d342a] overflow-hidden ${className}`}
    >
      <defs>
        <radialGradient id={`${uid}_bg`} cx={isLeft ? '20%' : '80%'} cy="28%" r="78%">
          <stop offset="0%" stopColor="#c8964a" stopOpacity="0.32" />
          <stop offset="55%" stopColor="#261e17" stopOpacity="0.92" />
          <stop offset="100%" stopColor="#0c0a08" stopOpacity="1" />
        </radialGradient>
        <linearGradient id={`${uid}_shadow`} x1={isLeft ? '0%' : '100%'} y1="0%" x2={isLeft ? '100%' : '0%'} y2="0%">
          <stop offset="0%" stopColor="#000000" stopOpacity="0" />
          <stop offset="48%" stopColor="#000000" stopOpacity="0.18" />
          <stop offset="100%" stopColor="#090705" stopOpacity="0.72" />
        </linearGradient>
        <clipPath id={`${uid}_clip`}>
          <rect x="0" y="0" width="100" height="100" />
        </clipPath>
      </defs>

      <g clipPath={`url(#${uid}_clip)`}>
        <rect x="0" y="0" width="100" height="100" fill={`url(#${uid}_bg)`} />

        {/* Subtle venetian blind noir strips */}
        <g opacity="0.1" fill="#e8dcc4">
          <rect x="0" y="12" width="100" height="4" />
          <rect x="0" y="26" width="100" height="4" />
          <rect x="0" y="40" width="100" height="4" />
        </g>

        {/* Shoulders / coat */}
        <path
          d="M8 104 C10 80 28 74 42 72 L58 72 C72 74 90 80 92 104 Z"
          fill={spec.coatColor}
        />
        {/* Collar & accent tie/scarf */}
        <path d="M40 72 L50 92 L60 72 L55 70 L50 82 L45 70 Z" fill="#e8dcc4" opacity="0.82" />
        <path d="M47 76 L50 96 L53 76 L50 73 Z" fill={spec.accentColor} />

        {/* Neck */}
        <rect x="43" y="64" width="14" height="14" rx="2" fill={spec.skinTone} />
        <path d="M43 66 Q50 76 57 66 L57 76 L43 76 Z" fill="#000" opacity="0.28" />

        {/* Back hair for bob / longer silhouettes */}
        {spec.hairStyle === 'bob' && (
          <path d="M24 44 C24 22 76 22 76 44 L78 72 C70 70 66 64 66 56 L34 56 C34 64 30 70 22 72 Z" fill={spec.hairColor} />
        )}

        {/* Face shape */}
        <path d={jawPath} fill={spec.skinTone} />

        {/* Eyes & brow shadow */}
        <g fill="#1b1510" opacity="0.88">
          <rect x="37" y="45" width="9" height="2" rx="1" />
          <rect x="54" y="45" width="9" height="2" rx="1" />
          <ellipse cx="41.5" cy="49.5" rx="2.1" ry="1.6" />
          <ellipse cx="58.5" cy="49.5" rx="2.1" ry="1.6" />
        </g>

        {/* Nose line */}
        <path d="M50 47 L49 57 L53 58" fill="none" stroke="#1b1510" strokeWidth="1.4" strokeOpacity="0.45" />

        {/* Mouth */}
        <path d="M44 63 Q50 64.5 56 62.5" fill="none" stroke="#2c1d18" strokeWidth="1.6" strokeOpacity="0.72" />

        {/* Facial hair */}
        {spec.facialHair === 'mustache' && (
          <path d="M42 60 Q50 57 58 60 Q54 62 50 61 Q46 62 42 60 Z" fill={spec.hairColor} />
        )}
        {spec.facialHair === 'beard' && (
          <path
            d="M34 58 C34 68 41 74 50 74 C59 74 66 68 66 58 L62 60 C58 65 42 65 38 60 Z"
            fill={spec.hairColor}
            opacity="0.92"
          />
        )}

        {/* Hair styles */}
        {spec.hairStyle === 'short' && (
          <path d="M29 44 C28 24 72 24 71 44 C66 36 34 36 29 44 Z" fill={spec.hairColor} />
        )}
        {spec.hairStyle === 'parted' && (
          <path d="M28 45 C27 23 73 22 72 45 C64 32 45 34 39 36 C34 38 31 41 28 45 Z" fill={spec.hairColor} />
        )}
        {spec.hairStyle === 'swept' && (
          <path d="M27 46 C26 22 74 20 73 45 C67 34 55 29 40 33 C33 35 29 40 27 46 Z" fill={spec.hairColor} />
        )}
        {spec.hairStyle === 'curly' && (
          <g fill={spec.hairColor}>
            <circle cx="34" cy="34" r="9" />
            <circle cx="46" cy="29" r="10" />
            <circle cx="59" cy="30" r="9" />
            <circle cx="67" cy="37" r="8" />
            <circle cx="30" cy="42" r="6" />
          </g>
        )}
        {spec.hairStyle === 'receding' && (
          <path d="M29 46 C29 36 34 32 39 33 C36 36 33 41 32 46 Z M71 46 C71 36 66 32 61 33 C64 36 67 41 68 46 Z" fill={spec.hairColor} />
        )}
        {spec.hairStyle === 'bob' && (
          <path d="M28 42 C29 25 71 25 72 42 C65 34 38 34 28 42 Z" fill={spec.hairColor} />
        )}

        {/* Glasses */}
        {spec.glasses && (
          <g fill="none" stroke="#c8964a" strokeWidth="1.4" opacity="0.88">
            <rect x="35" y="46" width="12.5" height="7" rx="1.8" />
            <rect x="52.5" y="46" width="12.5" height="7" rx="1.8" />
            <line x1="47.5" y1="49" x2="52.5" y2="49" />
          </g>
        )}

        {/* Hats */}
        {spec.hat === 'fedora' && (
          <g>
            <ellipse cx="50" cy="33" rx="33" ry="6" fill="#171310" />
            <path d="M29 33 L33 16 Q50 12 67 16 L71 33 Z" fill="#1f1914" />
            <rect x="31" y="28" width="38" height="4" fill={spec.accentColor} opacity="0.85" />
          </g>
        )}
        {spec.hat === 'cloche' && (
          <g>
            <path d="M25 40 C25 18 75 18 75 40 C63 35 37 35 25 40 Z" fill="#231c16" />
            <rect x="27" y="33" width="46" height="3.5" fill={spec.accentColor} opacity="0.8" />
          </g>
        )}
        {spec.hat === 'beret' && (
          <path d="M25 34 C22 20 68 14 76 28 C72 34 38 36 25 34 Z" fill={spec.accentColor} opacity="0.92" />
        )}
        {spec.hat === 'cap' && (
          <g>
            <path d="M28 36 C28 21 72 21 72 36 Z" fill="#231f1b" />
            <path d="M26 36 L68 36 L77 40 L30 40 Z" fill="#161310" />
          </g>
        )}

        {/* Chiaroscuro split-face shadow */}
        <rect x="0" y="0" width="100" height="100" fill={`url(#${uid}_shadow)`} />
      </g>
    </svg>
  );
}
