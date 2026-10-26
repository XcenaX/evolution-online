// A player's row of animals, in their order on the table. It hands every animal the pair cards on its gaps (the
// left one of two neighbours draws them across the gap) and watches the row: when two neighbours end up on different
// lines (a narrow side seat), their pair cards become headers on both, with the partner's number. A ghost slot
// shows where a new animal would go («Животным слева / справа»).
import { useLayoutEffect, useRef, useState, type ReactNode } from 'react';
import type { Animal, PlayerView } from '@evo/engine';
import { pairsOf, rowPairs, type AnimalPairs } from './pairs';

export function AnimalRow(p: {
  view: PlayerView;
  pid: string;
  className: string;
  ghost?: 'left' | 'right' | null;
  empty?: ReactNode;
  card(a: Animal, pairs: AnimalPairs, zi: number): ReactNode;
}) {
  const { view, pid } = p;
  const ref = useRef<HTMLDivElement>(null);
  const ids = rowPairs(view, pid).ids;
  const [wrapped, setWrapped] = useState('');
  // the outer edges of the row of cards (the ghost slot goes beyond them, out of the flow: nothing reflows)
  const [edges, setEdges] = useState({ l: 0, r: 0, w: 0, aw: 0 });
  const key = ids.join(',');
  useLayoutEffect(() => {
    const el = ref.current;
    if (!el) return;
    const measure = () => {
      const cards = Array.from(el.children).filter((c): c is HTMLElement => c instanceof HTMLElement && c.dataset.animal !== undefined);
      const out: number[] = [];
      for (let i = 0; i + 1 < cards.length; i++) {
        const a = cards[i];
        const b = cards[i + 1];
        // neighbours on one line share the bottom edge (the row is bottom-aligned) and follow left to right
        if (Math.abs(a.offsetTop + a.offsetHeight - (b.offsetTop + b.offsetHeight)) > 2 || b.offsetLeft <= a.offsetLeft) out.push(i);
      }
      const next = out.join(',');
      setWrapped((w) => (w === next ? w : next));
      if (cards.length) {
        const l = cards[0].offsetLeft;
        const last = cards[cards.length - 1];
        const r = last.offsetLeft + last.offsetWidth;
        const w = el.clientWidth;
        const aw = last.offsetWidth;
        setEdges((e) => (e.l === l && e.r === r && e.w === w && e.aw === aw ? e : { l, r, w, aw }));
      }
    };
    const ro = new ResizeObserver(measure);
    ro.observe(el);
    for (const c of Array.from(el.children)) ro.observe(c);
    measure();
    return () => ro.disconnect();
  }, [key]);
  const wset = new Set(wrapped ? wrapped.split(',').map(Number) : []);
  // with animals the ghost lies just beyond the end card, as wide as the free room there allows (a narrow slot rather
  // than one over the plate); with none it takes the place of the empty row
  const gap = 12;
  const roomAt = p.ghost === 'left' ? edges.l - gap : edges.w - edges.r - gap;
  const gw = Math.round(Math.max(70, Math.min(edges.aw, roomAt)));
  const ghostAt = !p.ghost || !ids.length ? undefined : { width: gw, left: p.ghost === 'left' ? edges.l - gap - gw : edges.r + gap };
  return (
    <div ref={ref} className={p.className} data-animals={pid}>
      {ids.map((id, i) => {
        const a = view.animals[id]!;
        // the left one of two neighbours lies over the right one: its pair cards cover the gap
        return p.card(a, pairsOf(view, id, wset), ids.length - i + 1);
      })}
      {p.ghost && (
        <div className={`ghost-slot ${ids.length ? 'beyond' : ''}`} style={ghostAt} aria-hidden>
          <span>{ids.length === 0 ? 'Новое животное' : p.ghost === 'left' ? '← сюда' : 'сюда →'}</span>
        </div>
      )}
      {ids.length === 0 && !p.ghost && p.empty}
    </div>
  );
}
