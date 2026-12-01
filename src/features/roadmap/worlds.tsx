/**
 * The five worlds of the learning-path map, one per level step. Each world has its own name, palette (in
 * roadmap.css under [data-world]), node shape, gate landmark and flat geometric scenery, so every level
 * looks and feels like a new stage of the game while the controls stay the same.
 */
export type Theme = 'meadow' | 'bamboo' | 'harbor' | 'peaks' | 'stars';
export type World = {
  number: number;
  theme: Theme;
  name: [string, string];
  /** One line about the place, shown under the world's name. */
  scene: [string, string];
  /** What a gate is in this world. */
  gate: [string, string];
};

export const worlds: Record<string, World> = {
  'rm-a1-a2': {
    number: 1,
    theme: 'meadow',
    name: ['Đồng cỏ bình minh', 'Dawn Meadow'],
    scene: ['Những bước đầu tiên dưới nắng sớm', 'First steps in the morning sun'],
    gate: ['Cổng gỗ', 'Wooden gate'],
  },
  'rm-a2-b1': {
    number: 2,
    theme: 'bamboo',
    name: ['Rừng tre', 'Bamboo Grove'],
    scene: ['Đường mòn xuyên rừng tre xanh', 'A trail through the green bamboo'],
    gate: ['Cổng làng', 'Village gate'],
  },
  'rm-b1-b2': {
    number: 3,
    theme: 'harbor',
    name: ['Phố cảng', 'Harbour Town'],
    scene: ['Dọc bến cảng về phía ngọn hải đăng', 'Along the quay to the lighthouse'],
    gate: ['Hải đăng', 'Lighthouse'],
  },
  'rm-b2-c1': {
    number: 4,
    theme: 'peaks',
    name: ['Núi tuyết', 'Snow Peaks'],
    scene: ['Leo qua những con đèo phủ tuyết', 'Climbing the snowy passes'],
    gate: ['Cờ đỉnh núi', 'Summit flag'],
  },
  'rm-c1-c2': {
    number: 5,
    theme: 'stars',
    name: ['Đài thiên văn', 'Star Observatory'],
    scene: ['Bản đồ sao của người thành thạo', 'A star chart for the fluent'],
    gate: ['Cổng sao', 'Star gate'],
  },
};

const fallback: World = worlds['rm-a1-a2'];
export const worldOf = (pathId: string) => worlds[pathId] ?? fallback;

/** The gate landmark of each world, drawn in the current text colour. */
export function GateIcon({ theme, size = 30 }: { theme: Theme; size?: number }) {
  const common = {
    width: size,
    height: size,
    viewBox: '0 0 32 32',
    fill: 'none',
    stroke: 'currentColor',
    strokeWidth: 2,
    strokeLinecap: 'round' as const,
    strokeLinejoin: 'round' as const,
    'aria-hidden': true,
    focusable: false,
  };
  switch (theme) {
    case 'meadow':
      return (
        <svg {...common}>
          <path d="M6 28V11M26 28V11M4 11h24M6 6l10-3 10 3M6 18h20M11 11v17M21 11v17" />
        </svg>
      );
    case 'bamboo':
      return (
        <svg {...common}>
          <path d="M3 11l13-7 13 7H3zM7 11v17M25 11v17M12 28v-9a4 4 0 0 1 8 0v9M5 15h22" />
        </svg>
      );
    case 'harbor':
      return (
        <svg {...common}>
          <path d="M13 28l1.5-17h3L19 28M12 11h8M14 7h4v4h-4zM16 3v4M6 8l6 2M26 8l-6 2M8 28h16M14 18h4M13.5 23h5" />
        </svg>
      );
    case 'peaks':
      return (
        <svg {...common}>
          <path d="M3 28l10-15 5 7 4-5 7 13H3zM13 13V4M13 4l7 2.5L13 9M10 18l3 2 3-2" />
        </svg>
      );
    case 'stars':
      return (
        <svg {...common}>
          <circle cx="16" cy="16" r="8" />
          <path d="M3 19c5 4 21 4 26-6M16 3v3M27 7l-2 2M5 7l2 2M16 13l1 2.2 2.4.3-1.8 1.6.5 2.4-2.1-1.2-2.1 1.2.5-2.4-1.8-1.6 2.4-.3z" />
        </svg>
      );
  }
}

/**
 * Flat geometric scenery for the edges of a world's map: hills and flowers, bamboo, quays and boats,
 * snowy peaks, planets and constellations. Decoration only, coloured by the world's palette.
 */
export function Scenery({ theme, variant }: { theme: Theme; variant: number }) {
  const v = variant % 3;
  const svg = (children: React.ReactNode) => (
    <svg viewBox="0 0 120 120" className="rm-scenery-art" aria-hidden="true" focusable="false">
      {children}
    </svg>
  );
  switch (theme) {
    case 'meadow':
      return svg(
        v === 0 ? (
          <>
            <ellipse cx="60" cy="112" rx="62" ry="30" className="s-1" />
            <ellipse cx="22" cy="118" rx="40" ry="22" className="s-2" />
            <circle cx="88" cy="40" r="16" className="s-sun" />
          </>
        ) : v === 1 ? (
          <>
            <path d="M58 118V70M58 86c-10-2-16-10-16-18 9 1 15 8 16 18z" className="s-stem" />
            <circle cx="58" cy="62" r="9" className="s-sun" />
            <circle cx="58" cy="62" r="4" className="s-2" />
            <path d="M30 118V88" className="s-stem" />
            <circle cx="30" cy="84" r="6" className="s-flower" />
          </>
        ) : (
          <>
            <ellipse cx="70" cy="114" rx="55" ry="24" className="s-2" />
            <path d="M28 96l10-26 10 26z" className="s-1" />
            <rect x="35" y="96" width="6" height="12" className="s-stem" />
          </>
        ),
      );
    case 'bamboo':
      return svg(
        <>
          {[0, 1, 2].map((i) => {
            const x = 28 + i * 26 + v * 4;
            const top = 10 + ((i + v) % 3) * 14;
            return (
              <g key={i}>
                <rect x={x} y={top} width="9" height={120 - top} rx="3" className="s-1" />
                {[0, 1, 2, 3].map((k) => (
                  <rect
                    key={k}
                    x={x - 1}
                    y={top + 22 + k * 24}
                    width="11"
                    height="3"
                    rx="1.5"
                    className="s-2"
                  />
                ))}
                <ellipse
                  cx={x + 16}
                  cy={top + 30}
                  rx="11"
                  ry="4"
                  transform={`rotate(-30 ${x + 16} ${top + 30})`}
                  className="s-leaf"
                />
              </g>
            );
          })}
          {v === 1 && <circle cx="96" cy="28" r="7" className="s-lantern" />}
        </>,
      );
    case 'harbor':
      return svg(
        v === 0 ? (
          <>
            <rect x="18" y="44" width="30" height="76" className="s-1" />
            <rect x="52" y="64" width="26" height="56" className="s-2" />
            <rect x="82" y="34" width="22" height="86" className="s-1" />
            {[0, 1, 2, 3].map((k) => (
              <rect key={k} x="25" y={54 + k * 14} width="6" height="6" className="s-window" />
            ))}
            {[0, 1, 2, 3, 4].map((k) => (
              <rect key={k} x="88" y={44 + k * 14} width="5" height="6" className="s-window" />
            ))}
          </>
        ) : v === 1 ? (
          <>
            <path d="M14 96h92l-12 16H26z" className="s-1" />
            <path d="M60 94V48l26 40z" className="s-sail" />
            <path d="M0 116q15-8 30 0t30 0 30 0 30 0" className="s-wave" />
          </>
        ) : (
          <>
            <path d="M0 104q15-8 30 0t30 0 30 0 30 0V120H0z" className="s-2" />
            <circle cx="84" cy="36" r="14" className="s-sun" />
            <path d="M24 86l8-24 8 24z" className="s-1" />
          </>
        ),
      );
    case 'peaks':
      return svg(
        <>
          <path
            d={v === 1 ? 'M0 120L44 42l30 44 16-20 30 54z' : 'M0 120L56 30l64 90z'}
            className="s-1"
          />
          <path
            d={v === 1 ? 'M44 42l-12 21h9l6-7 7 9z' : 'M56 30l-16 26h11l6-8 8 10 7-6z'}
            className="s-snow"
          />
          {[0, 1, 2].map((k) => (
            <path
              key={k}
              d={`M${18 + k * 34} ${18 + ((k + v) % 2) * 14}l6 0M${21 + k * 34} ${15 + ((k + v) % 2) * 14}l0 6`}
              className="s-flake"
            />
          ))}
        </>,
      );
    case 'stars':
      return svg(
        <>
          {v === 0 ? (
            <>
              <circle cx="66" cy="62" r="20" className="s-1" />
              <ellipse
                cx="66"
                cy="62"
                rx="34"
                ry="8"
                transform="rotate(-18 66 62)"
                className="s-ring"
              />
            </>
          ) : v === 1 ? (
            <path d="M20 90L44 60l26 14 30-38" className="s-line" />
          ) : (
            <circle cx="70" cy="50" r="12" className="s-2" />
          )}
          {[
            [18, 22],
            [96, 18],
            [104, 96],
            [30, 104],
            [52, 30],
            [20, 90],
            [44, 60],
            [70, 74],
            [100, 36],
          ].map(([x, y], k) => (
            <circle key={k} cx={x} cy={y} r={k % 3 === 0 ? 2.4 : 1.4} className="s-star" />
          ))}
        </>,
      );
  }
}
