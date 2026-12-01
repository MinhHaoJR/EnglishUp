import { useEffect, useState, type CSSProperties } from 'react';

const DIGITS = ['0', '1', '2', '3', '4', '5', '6', '7', '8', '9'];

/**
 * A scoreboard number whose digits roll up into place, as on a stadium board; later changes roll too.
 * Each reel is as wide as the digit it stops on, so "15" reads as one number once it settles.
 * Screen readers and text search get the plain value; the reels are decoration.
 */
export function Odometer({ value, delay = 0 }: { value: number; delay?: number }) {
  const [rolled, setRolled] = useState(false);
  useEffect(() => {
    // Paint the reels at zero first, so the first change is animated.
    const frame = window.requestAnimationFrame(() => setRolled(true));
    return () => window.cancelAnimationFrame(frame);
  }, []);
  const text = String(Math.max(0, Math.round(value)));
  return (
    <span className="dash-odo">
      <span className="dash-sr">{text}</span>
      <span className="dash-odo-reels" aria-hidden="true">
        {text.split('').map((digit, i) => (
          <span
            // Keyed from the right, so 9 → 10 adds a reel instead of rolling every digit.
            key={text.length - i}
            className="dash-odo-reel"
            style={
              {
                '--d': rolled ? Number(digit) : 0,
                '--delay': `${delay + (text.length - 1 - i) * 90}ms`,
              } as CSSProperties
            }
          >
            <span className="dash-odo-size">{digit}</span>
            <span className="dash-odo-strip">
              {DIGITS.map((d) => (
                <span key={d}>{d}</span>
              ))}
            </span>
          </span>
        ))}
      </span>
    </span>
  );
}
