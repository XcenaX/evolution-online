// Food tokens (the cubes of the box: red from the food bank, blue extra, yellow fat) and dice: small inline SVGs.

export type TokenColor = 'red' | 'blue' | 'yellow';
// [top, front, side]
const TOKEN: Record<TokenColor, [string, string, string]> = {
  red: ['#ff7a52', '#e8401e', '#a5260f'],
  blue: ['#7cc4ff', '#1f8fe0', '#125c9c'],
  yellow: ['#fff58a', '#f6d31c', '#b8960a'],
};

/** A food cube; `empty` — the dashed square of a needed, not yet eaten token. */
export function Token({ color, size = 14, empty = false }: { color: TokenColor; size?: number; empty?: boolean }) {
  const [top, front, side] = TOKEN[color];
  if (empty)
    return (
      <svg className="token empty" width={size} height={size} viewBox="0 0 20 20" aria-hidden>
        <rect x="2" y="4" width="14" height="14" rx="1.5" fill="#0b5a2a14" stroke="#0b5a2a" strokeOpacity="0.55" strokeWidth="1.5" strokeDasharray="3 2" />
      </svg>
    );
  return (
    <svg className={`token ${color}`} width={size} height={size} viewBox="0 0 20 20" aria-hidden>
      <path d="M1.5 5.5 5.5 1.5H19l-4 4z" fill={top} />
      <path d="M15 5.5 19 1.5V15l-4 4z" fill={side} />
      <rect x="1.5" y="5.5" width="13.5" height="13.5" fill={front} />
      <path d="M1.5 5.5 5.5 1.5H19V15l-4 4H1.5z" fill="none" stroke="#0006" strokeWidth="0.8" strokeLinejoin="round" />
      <path d="M3 7.5h6" stroke="#fff" strokeOpacity="0.35" strokeWidth="1.4" strokeLinecap="round" />
    </svg>
  );
}

/** The green shelter token of the Plants: a round token with a leaf held over it. */
export function Shelter({ size = 18 }: { size?: number }) {
  return (
    <svg className="token shelter" width={size} height={size} viewBox="0 0 24 24" aria-hidden>
      <circle cx="12" cy="12" r="11.2" fill="#1d5a28" />
      <circle cx="12" cy="12" r="9.6" fill="#86cf6e" />
      <path d="M4.2 14.2C4.4 7.8 10.8 3.6 19.6 4.8c.9 6-2.2 11.8-8.6 12.4-2.8.3-5.4-.9-6.8-3z" fill="#e2f6cf" stroke="#1d5a28" strokeWidth="1.1" strokeLinejoin="round" />
      <path d="M6.2 14.6 17.2 7.2M9.4 12.4 9 9M12.8 10.2l-.5-3M9.8 12.2l4.2 2.2M13.2 10l3.8 1.8" fill="none" stroke="#1d5a28" strokeWidth="1" strokeLinecap="round" />
    </svg>
  );
}

const PIPS: Record<number, [number, number][]> = {
  1: [[2, 2]],
  2: [[1, 1], [3, 3]],
  3: [[1, 1], [2, 2], [3, 3]],
  4: [[1, 1], [3, 1], [1, 3], [3, 3]],
  5: [[1, 1], [3, 1], [2, 2], [1, 3], [3, 3]],
  6: [[1, 1], [3, 1], [1, 2], [3, 2], [1, 3], [3, 3]],
};

export function DieFace({ value, size = 40, tone = 'light' }: { value: number; size?: number; tone?: 'light' | 'red' }) {
  const bg = tone === 'red' ? ['#ff9a86', '#c8321e'] : ['#ffffff', '#ddd6c6'];
  const pip = tone === 'red' ? '#fff' : '#1d140c';
  return (
    <svg className="die-face" width={size} height={size} viewBox="0 0 40 40" aria-label={`${value}`}>
      <defs>
        <linearGradient id={`dg-${tone}`} x1="0" y1="0" x2="1" y2="1">
          <stop offset="0" stopColor={bg[0]} />
          <stop offset="1" stopColor={bg[1]} />
        </linearGradient>
      </defs>
      <rect x="1.5" y="2.5" width="37" height="37" rx="8" fill="#0005" />
      <rect x="1.5" y="1" width="37" height="36" rx="8" fill={`url(#dg-${tone})`} />
      {(PIPS[value] ?? []).map(([x, y], i) => (
        <circle key={i} cx={x * 9 + 2} cy={y * 9 + 0.5} r="3.6" fill={pip} />
      ))}
    </svg>
  );
}
