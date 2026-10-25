// My hand as a fan of cards. Playable cards glow; a click opens the big preview.
import { useLayoutEffect, useRef, useState } from 'react';
import type { Cid, PlayerView } from '@evo/engine';
import { useDirector } from '../director/director';
import { CardFace } from './Cards';

export function Hand(props: { view: PlayerView; me: string; playable: Set<Cid>; selected: Cid | null; cardW: number; onCard: (cid: Cid) => void }) {
  const { view, cardW } = props;
  const me = view.players.find((p) => p.id === props.me);
  const hidden = useDirector((s) => s.hidden);
  const ref = useRef<HTMLDivElement>(null);
  const [w, setW] = useState(600);
  useLayoutEffect(() => {
    const el = ref.current;
    if (!el) return;
    const ro = new ResizeObserver(() => setW(el.clientWidth));
    ro.observe(el);
    setW(el.clientWidth);
    return () => ro.disconnect();
  }, []);
  const cards = me?.hand ?? [];
  const n = cards.length;
  const cardH = Math.round(cardW * 1.4);
  // keep the rotated corners of the outer cards on the screen
  const room = w - cardW - Math.min(40, cardW * 0.35);
  const step = n > 1 ? Math.min(cardW * 1.06, room / (n - 1)) : 0;
  const total = cardW + step * Math.max(0, n - 1);
  const x0 = (w - total) / 2;
  const tilt = Math.min(5, 26 / Math.max(1, n));
  return (
    <div className="hand" ref={ref} style={{ height: n ? cardH + 26 : 34 }} data-seat-hand={props.me}>
      {n === 0 && <div className="hand-empty">В руке пусто</div>}
      {cards.map((cid, i) => {
        const off = i - (n - 1) / 2;
        const playable = props.playable.has(cid);
        const sel = props.selected === cid;
        return (
          <div
            key={cid}
            className={`hand-card ${playable ? 'playable' : ''} ${sel ? 'selected' : ''} ${hidden[`h${cid}`] ? 'is-hidden' : ''}`}
            data-hand-card={cid}
            style={{
              left: x0 + i * step,
              width: cardW,
              height: cardH,
              zIndex: sel ? 50 : i + 1,
              ['--rot' as string]: `${off * tilt}deg`,
              ['--lift' as string]: `${Math.min(9, off * off) * 1.5}px`,
            }}
            onClick={() => props.onCard(cid)}
          >
            <CardFace def={view.cards[cid]} compact={cardW < 90} />
          </div>
        );
      })}
    </div>
  );
}
