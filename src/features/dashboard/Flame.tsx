import { useId } from 'react';

/**
 * The streak flame, drawn as three tongues of fire over its own light.
 * `lit` burns and flickers; otherwise only an ember glows, brighter while a streak is still alive.
 */
export function Flame({ lit, alive }: { lit: boolean; alive: boolean }) {
  const id = useId().replace(/:/g, '');
  const state = lit ? 'lit' : alive ? 'ember' : 'out';
  return (
    <svg
      className="dash-flame"
      data-state={state}
      viewBox="0 0 64 80"
      width="64"
      height="80"
      aria-hidden="true"
      focusable="false"
    >
      <defs>
        <radialGradient id={`${id}-light`} cx="50%" cy="62%" r="50%">
          <stop offset="0%" stopColor="#ffb347" stopOpacity="0.55" />
          <stop offset="100%" stopColor="#ffb347" stopOpacity="0" />
        </radialGradient>
        <linearGradient id={`${id}-outer`} x1="0" y1="0" x2="0" y2="1">
          <stop offset="0%" stopColor={lit ? '#ffb02e' : '#8b95b8'} />
          <stop offset="100%" stopColor={lit ? '#ec4a13' : '#5d6790'} />
        </linearGradient>
        <linearGradient id={`${id}-mid`} x1="0" y1="0" x2="0" y2="1">
          <stop offset="0%" stopColor={lit ? '#ffd76a' : '#a8b1cf'} />
          <stop offset="100%" stopColor={lit ? '#ff8f1f' : '#7c86aa'} />
        </linearGradient>
        <linearGradient id={`${id}-core`} x1="0" y1="0" x2="0" y2="1">
          <stop offset="0%" stopColor="#fff7d6" />
          <stop offset="100%" stopColor={lit ? '#ffd45c' : '#ff9f43'} />
        </linearGradient>
      </defs>
      <g className="dash-flame-body">
        <ellipse className="f-light" cx="32" cy="50" rx="31" ry="30" fill={`url(#${id}-light)`} />
        <path
          className="f-outer"
          fill={`url(#${id}-outer)`}
          d="M33 4C38 16 53 27 53 46C53 63 44 76 32 76C20 76 11 64 11 48C11 38 16 31 21 25C21 32 24 36 28 38C27 27 29 14 33 4Z"
        />
        <path
          className="f-mid"
          fill={`url(#${id}-mid)`}
          d="M33 26C36 34 45 40 45 52C45 63 39 70 32 70C25 70 19 64 19 55C19 48 23 44 26 40C27 46 29 48 31 49C30 41 31 33 33 26Z"
        />
        <path
          className="f-core"
          fill={`url(#${id}-core)`}
          d="M32 44C35 50 39 54 39 60C39 66 36 69 32 69C28 69 25 66 25 61C25 56 29 52 32 44Z"
        />
      </g>
    </svg>
  );
}

/** A small flame for the week row: drawn in the current text colour. */
export function FlameMark({ size = 14 }: { size?: number }) {
  return (
    <svg
      className="dash-flame-mark"
      viewBox="0 0 64 80"
      width={size}
      height={(size * 80) / 64}
      aria-hidden="true"
      focusable="false"
    >
      <path
        fill="currentColor"
        d="M33 4C38 16 53 27 53 46C53 63 44 76 32 76C20 76 11 64 11 48C11 38 16 31 21 25C21 32 24 36 28 38C27 27 29 14 33 4Z"
      />
    </svg>
  );
}
