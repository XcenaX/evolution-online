// Food tokens and dice: small inline SVGs.

export type TokenColor = 'red' | 'blue' | 'yellow';
const TOKEN: Record<TokenColor, [string, string, string]> = {
  red: ['#ff8a70', '#d23a22', '#7d1a0c'],
  blue: ['#8cc4ff', '#2f6fd6', '#16336e'],
  yellow: ['#fff3a0', '#f0c419', '#8a6a06'],
};

export function Token({ color, size = 14, empty = false }: { color: TokenColor; size?: number; empty?: boolean }) {
  const [hi, mid, lo] = TOKEN[color];
  if (empty)
    return (
      <svg className="token empty" width={size} height={size} viewBox="0 0 20 20" aria-hidden>
        <circle cx="10" cy="10" r="8" fill="#0003" stroke="#ffffff55" strokeWidth="1.6" strokeDasharray="3 2" />
      </svg>
    );
  return (
    <svg className={`token ${color}`} width={size} height={size} viewBox="0 0 20 20" aria-hidden>
      <circle cx="10" cy="10.8" r="8.6" fill={lo} />
      <circle cx="10" cy="9.6" r="8.4" fill={mid} />
      <circle cx="10" cy="9.6" r="5.6" fill="none" stroke={hi} strokeOpacity="0.55" strokeWidth="1.2" />
      <ellipse cx="7.4" cy="6.6" rx="2.6" ry="1.6" fill="#fff" opacity="0.55" />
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
