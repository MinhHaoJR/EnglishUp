import { useBi } from '../../i18n';
import { levelNames, type VstepLevel } from '../../services/vstep';
import { useMark } from './format';

/** The VSTEP 3–5 scale: below 4.0 no level, then levels 3, 4 and 5 (B1, B2, C1). */
const BANDS: { from: number; top: number; to: number; level: VstepLevel | null }[] = [
  { from: 0, top: 3.5, to: 4, level: null },
  { from: 4, top: 5.5, to: 6, level: 'B1' },
  { from: 6, top: 8, to: 8.5, level: 'B2' },
  { from: 8.5, top: 10, to: 10, level: 'C1' },
];

/** The scale from 0 to 10 with its levels as a ruler; a mark, when given, is pinned on it. */
export default function BandScale({ score }: { score?: number }) {
  const bi = useBi();
  const mark = useMark();
  const pinned = typeof score === 'number';
  const inBand = (band: (typeof BANDS)[number]) =>
    pinned && score >= band.from && (score < band.to || band.to === 10);
  return (
    <div className={pinned ? 'vstep-scale has-pin' : 'vstep-scale'}>
      <div className="vstep-scale-bar" aria-hidden="true">
        {BANDS.map((band) => (
          <span
            key={band.from}
            data-level={band.level ?? 'none'}
            style={{ flexGrow: band.to - band.from }}
          />
        ))}
        {pinned && (
          <span className="vstep-scale-pin" style={{ left: `${score * 10}%` }}>
            <span>{mark(score)}</span>
          </span>
        )}
      </div>
      <ol className="vstep-scale-key">
        {BANDS.map((band) => (
          <li
            key={band.from}
            data-level={band.level ?? 'none'}
            style={{ flexGrow: band.to - band.from }}
            aria-current={inBand(band) ? 'true' : undefined}
          >
            <span className="vstep-scale-name">
              {band.level ? bi(...levelNames[band.level]) : bi('Chưa xếp bậc', 'No level')}
            </span>
            <span className="vstep-scale-range">
              {mark(band.from)}–{mark(band.top)}
            </span>
          </li>
        ))}
      </ol>
    </div>
  );
}
