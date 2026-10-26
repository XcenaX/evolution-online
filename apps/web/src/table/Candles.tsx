// Decorative candle lights on the table corners (ported from ЭСБМ components/Candles.tsx; styles in styles.css).
import type { CSSProperties } from 'react';

const CANDLES = [
  { x: '3%', y: '7%', size: 520, delay: 0, period: 3.7 },
  { x: '97%', y: '9%', size: 460, delay: -1.9, period: 4.3 },
];

export function Candles() {
  return (
    <div className="tavern-candles" aria-hidden>
      {CANDLES.map((c, i) => (
        <div
          key={i}
          className="tavern-candle"
          style={{ left: c.x, top: c.y, '--size': `${c.size}px`, '--t1': `${c.period}s`, '--t2': `${(c.period * 1.43).toFixed(2)}s`, '--d': `${c.delay}s` } as CSSProperties}
        >
          <div className="tavern-candle-glow" />
          <div className="tavern-candle-core" />
          <div className="tavern-candle-holder">
            <div className="tavern-candle-wax" />
            <div className="tavern-candle-flame" />
          </div>
        </div>
      ))}
    </div>
  );
}
