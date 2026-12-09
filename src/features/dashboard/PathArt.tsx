import type { SVGProps } from 'react';

const baseSvg: SVGProps<SVGSVGElement> = {
  'aria-hidden': true,
  focusable: false,
};

/** Scenic decorative SVG illustrations tucked inside the bottom-right corner of each stage card. */
export function StageArt({ variant }: { variant: number }) {
  const kind = variant % 5;

  if (kind === 0) {
    // Serene cottage / pagoda garden nestled on emerald hills
    return (
      <svg {...baseSvg} viewBox="0 0 110 88" className="dash-leg-art-svg">
        <defs>
          <linearGradient id="st-hill-0" x1="0" y1="0" x2="1" y2="1">
            <stop offset="0%" stopColor="#6ee7b7" />
            <stop offset="100%" stopColor="#059669" />
          </linearGradient>
        </defs>
        <path d="M6 86c16-24 44-30 98-18v18H6z" fill="url(#st-hill-0)" opacity="0.34" />
        <path d="M36 86c18-16 42-22 68-14v14H36z" fill="#10b981" opacity="0.28" />
        <rect x="46" y="47" width="38" height="27" rx="3" fill="#fffbeb" stroke="#0f766e" strokeWidth="1.6" />
        <path d="M40 48 65 30l25 18H40z" fill="#0d9488" stroke="#065f46" strokeWidth="1.6" strokeLinejoin="round" />
        <path d="M48 37 65 25l17 12H48z" fill="#14b8a6" stroke="#065f46" strokeWidth="1.4" strokeLinejoin="round" />
        <rect x="61" y="57" width="8" height="17" rx="1.5" fill="#d97706" />
        <rect x="50" y="54" width="7" height="7" rx="1.5" fill="#99f6e4" stroke="#0f766e" strokeWidth="1.2" />
        <rect x="73" y="54" width="7" height="7" rx="1.5" fill="#99f6e4" stroke="#0f766e" strokeWidth="1.2" />
        <circle cx="31" cy="54" r="9" fill="#fbcfe8" opacity="0.9" />
        <circle cx="39" cy="49" r="7" fill="#f9a8d4" opacity="0.85" />
        <rect x="33" y="61" width="3" height="14" rx="1" fill="#78350f" />
      </svg>
    );
  }

  if (kind === 1) {
    // Iconic clock tower & sunlit London bridge skyline
    return (
      <svg {...baseSvg} viewBox="0 0 110 88" className="dash-leg-art-svg">
        <defs>
          <linearGradient id="st-sky-1" x1="0" y1="0" x2="0" y2="1">
            <stop offset="0%" stopColor="#93c5fd" />
            <stop offset="100%" stopColor="#2563eb" />
          </linearGradient>
        </defs>
        <path d="M12 76h86v10H12z" fill="url(#st-sky-1)" opacity="0.22" />
        <path d="M16 74c12-10 26-10 38 0" fill="none" stroke="#3b82f6" strokeWidth="2.4" opacity="0.55" />
        <rect x="64" y="29" width="20" height="49" rx="2" fill="#e0f2fe" stroke="#1d4ed8" strokeWidth="1.6" />
        <path d="M62 29 74 10l12 19H62z" fill="#1e40af" stroke="#1e3a8a" strokeWidth="1.4" strokeLinejoin="round" />
        <circle cx="74" cy="41" r="7" fill="#ffffff" stroke="#1d4ed8" strokeWidth="1.6" />
        <path d="M74 37v4l3 2" stroke="#1e3a8a" strokeWidth="1.5" strokeLinecap="round" fill="none" />
        <rect x="68" y="54" width="4" height="14" rx="1" fill="#93c5fd" />
        <rect x="76" y="54" width="4" height="14" rx="1" fill="#93c5fd" />
        <rect x="28" y="50" width="24" height="28" rx="3" fill="#eff6ff" stroke="#3b82f6" strokeWidth="1.4" opacity="0.88" />
        <circle cx="32" cy="24" r="6" fill="#fde68a" opacity="0.7" />
      </svg>
    );
  }

  if (kind === 2) {
    // Sleek headphones & shimmering indigo audio equalizer waves
    return (
      <svg {...baseSvg} viewBox="0 0 110 88" className="dash-leg-art-svg">
        <defs>
          <linearGradient id="st-hp-2" x1="0" y1="0" x2="1" y2="1">
            <stop offset="0%" stopColor="#a5b4fc" />
            <stop offset="100%" stopColor="#4f46e5" />
          </linearGradient>
        </defs>
        <g fill="#6366f1" opacity="0.28">
          <rect x="14" y="58" width="4" height="20" rx="2" />
          <rect x="22" y="48" width="4" height="30" rx="2" />
          <rect x="30" y="54" width="4" height="24" rx="2" />
          <rect x="38" y="42" width="4" height="36" rx="2" />
          <rect x="46" y="52" width="4" height="26" rx="2" />
        </g>
        <path
          d="M44 48v-4a22 22 0 0 1 44 0v4"
          fill="none"
          stroke="#312e81"
          strokeWidth="5.5"
          strokeLinecap="round"
        />
        <path
          d="M44 48v-4a22 22 0 0 1 44 0v4"
          fill="none"
          stroke="url(#st-hp-2)"
          strokeWidth="2.8"
          strokeLinecap="round"
        />
        <rect x="37" y="44" width="12" height="24" rx="6" fill="url(#st-hp-2)" stroke="#312e81" strokeWidth="1.6" />
        <rect x="83" y="44" width="12" height="24" rx="6" fill="url(#st-hp-2)" stroke="#312e81" strokeWidth="1.6" />
        <circle cx="91" cy="22" r="3" fill="#c4b5fd" />
        <circle cx="34" cy="28" r="2.2" fill="#818cf8" />
      </svg>
    );
  }

  if (kind === 3) {
    // Open ruled spiral notebook & golden fountain pen
    return (
      <svg {...baseSvg} viewBox="0 0 110 88" className="dash-leg-art-svg">
        <defs>
          <linearGradient id="st-nb-3" x1="0" y1="0" x2="1" y2="1">
            <stop offset="0%" stopColor="#fffbeb" />
            <stop offset="100%" stopColor="#fde68a" />
          </linearGradient>
        </defs>
        <rect x="36" y="20" width="48" height="58" rx="7" transform="rotate(-6 60 49)" fill="url(#st-nb-3)" stroke="#b45309" strokeWidth="1.7" />
        <path d="M46 34h26M47 43h26M48 52h20M49 61h16" stroke="#d97706" strokeWidth="2" strokeLinecap="round" opacity="0.65" />
        <path d="M95 26 70 67l-6 4 2-7 25-41 4 3z" fill="#1e3a8a" stroke="#0f172a" strokeWidth="1.3" strokeLinejoin="round" />
        <path d="M91 23l5 3-3 5-5-3 3-5z" fill="#f59e0b" />
        <circle cx="28" cy="64" r="7" fill="#fed7aa" opacity="0.7" />
      </svg>
    );
  }

  // Radiant compass & star chart
  return (
    <svg {...baseSvg} viewBox="0 0 110 88" className="dash-leg-art-svg">
      <circle cx="64" cy="48" r="26" fill="#fce7f3" stroke="#be185d" strokeWidth="1.8" opacity="0.88" />
      <circle cx="64" cy="48" r="18" fill="none" stroke="#f472b6" strokeWidth="1.4" strokeDasharray="3 3" />
      <path d="M64 29l5 14 14 5-14 5-5 14-5-14-14-5 14-5 5-14z" fill="#db2777" />
    </svg>
  );
}

/** Sunlit cherry-blossom petals drifting subtly across the top sky of the Overview hero. */
export function SakuraPetals() {
  return (
    <svg {...baseSvg} viewBox="0 0 600 180" className="dash-sakura" preserveAspectRatio="none">
      <g className="dash-petal p1">
        <ellipse cx="90" cy="46" rx="6" ry="3.2" transform="rotate(-28 90 46)" />
        <ellipse cx="220" cy="30" rx="5" ry="2.8" transform="rotate(20 220 30)" />
        <ellipse cx="470" cy="54" rx="6" ry="3.2" transform="rotate(-35 470 54)" />
      </g>
      <g className="dash-petal p2">
        <ellipse cx="148" cy="96" rx="5.5" ry="3" transform="rotate(18 148 96)" />
        <ellipse cx="360" cy="42" rx="4.8" ry="2.6" transform="rotate(-14 360 42)" />
        <ellipse cx="535" cy="94" rx="5.5" ry="3" transform="rotate(26 535 94)" />
      </g>
      <g className="dash-sparkle" fill="#fef08a">
        <circle cx="170" cy="24" r="2.2" />
        <circle cx="315" cy="18" r="2.8" />
        <circle cx="430" cy="34" r="2.2" />
        <circle cx="512" cy="22" r="2.6" />
      </g>
    </svg>
  );
}

/** Golden champion cup surrounded by laurel leaves for the motivational Overview footer. */
export function TrophyMedal() {
  return (
    <svg {...baseSvg} viewBox="0 0 96 86" className="dash-motto-trophy">
      <defs>
        <linearGradient id="tr-gold" x1="0" y1="0" x2="1" y2="1">
          <stop offset="0%" stopColor="#fef08a" />
          <stop offset="48%" stopColor="#f59e0b" />
          <stop offset="100%" stopColor="#b45309" />
        </linearGradient>
        <linearGradient id="tr-rim" x1="0" y1="0" x2="0" y2="1">
          <stop offset="0%" stopColor="#ffffff" stopOpacity="0.9" />
          <stop offset="100%" stopColor="#fde68a" stopOpacity="0.2" />
        </linearGradient>
      </defs>
      {/* Laurel leaves */}
      <path
        d="M25 65c-9-7-13-18-11-30m62 30c9-7 13-18 11-30"
        fill="none"
        stroke="#fbbf24"
        strokeWidth="2.4"
        strokeLinecap="round"
        opacity="0.88"
      />
      <circle cx="16" cy="44" r="3" fill="#fde047" />
      <circle cx="19" cy="54" r="3" fill="#fbbf24" />
      <circle cx="80" cy="44" r="3" fill="#fde047" />
      <circle cx="77" cy="54" r="3" fill="#fbbf24" />
      {/* Handles */}
      <path d="M31 24H21c-2 0-3 2-2 5 2 8 7 12 14 13" fill="none" stroke="url(#tr-gold)" strokeWidth="4" strokeLinecap="round" />
      <path d="M65 24h10c2 0 3 2 2 5-2 8-7 12-14 13" fill="none" stroke="url(#tr-gold)" strokeWidth="4" strokeLinecap="round" />
      {/* Cup body */}
      <path
        d="M30 17h36v19c0 11-8 19-18 19s-18-8-18-19V17z"
        fill="url(#tr-gold)"
        stroke="#fef3c7"
        strokeWidth="1.5"
      />
      <path d="M35 21h9v24c-4-3-7-8-9-14V21z" fill="url(#tr-rim)" opacity="0.65" />
      {/* Pedestal & base */}
      <rect x="44" y="55" width="8" height="12" rx="2" fill="url(#tr-gold)" />
      <rect x="33" y="67" width="30" height="9" rx="3" fill="#92400e" stroke="#fbbf24" strokeWidth="1.5" />
      <path d="M48 25l2.2 4.6 5 .7-3.6 3.5.9 5-4.5-2.4-4.5 2.4.9-5-3.6-3.5 5-.7z" fill="#fffbeb" opacity="0.95" />
    </svg>
  );
}

/** Celebratory horizon footer with the cheerful mascot avatar, motto, and golden trophy medal. */
export function MottoBanner({
  bi,
  className = 'dash-path-motto',
}: {
  bi: (vi: string, en: string) => string;
  className?: string;
}) {
  return (
    <div className={className} aria-hidden="true">
      <div className="dash-motto-kid">
        <span className="dash-motto-kid-ring">
          <img src="/art/dash-kid.webp" width={72} height={72} alt="" draggable={false} />
        </span>
      </div>
      <p className="dash-motto-copy">
        <span className="dash-motto-lead">{bi('Học hôm nay –', 'Learn today –')}</span>{' '}
        <span className="dash-motto-gold">{bi('Vững tương lai!', 'Shape tomorrow!')}</span>
      </p>
      <div className="dash-motto-cup">
        <TrophyMedal />
      </div>
    </div>
  );
}
