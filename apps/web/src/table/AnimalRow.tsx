// A player's row of animals, in their order on the table. It hands every animal the pair cards on its gaps (the
// left one of two neighbours draws them across the gap) and watches the row: when two neighbours end up on different
// lines (a narrow side seat), their pair cards become headers on both, with the partner's number. A ghost slot
// shows where a new animal would go («Животным слева / справа»).
// Continents: `PlayerRows` splits a player's zone into the three locations — Laurasia, Gondwana and the Ocean, side
// by side like the divider card (each tinted, its name on a band under it), one row of animals in each.
import { useLayoutEffect, useRef, useState, type ReactNode } from 'react';
import { LOCS, LOC_NAMES, type Animal, type Loc, type PlayerView, type Remnant } from '@evo/engine';
import { isContinents } from './Banks';
import { pairsOf, rowPairs, type AnimalPairs } from './pairs';

export interface RowProps {
  view: PlayerView;
  pid: string;
  className: string;
  ghost?: 'left' | 'right' | null;
  empty?: ReactNode;
  card(a: Animal, pairs: AnimalPairs, zi: number): ReactNode;
  /** Regeneration: the trait cards of an eaten animal lying in the row (after the animals). */
  remnant?(r: Remnant): ReactNode;
}

export function AnimalRow(p: RowProps & { loc?: Loc }) {
  const { view, pid, loc } = p;
  const ref = useRef<HTMLDivElement>(null);
  const ids = rowPairs(view, pid, loc).ids;
  const remnants = (view.remnants ?? []).filter((r) => r.owner === pid && (!loc || r.loc === loc));
  const [wrapped, setWrapped] = useState('');
  // the outer edges of the row of cards (the ghost slot goes beyond them, out of the flow: nothing reflows)
  const [edges, setEdges] = useState({ l: 0, r: 0, w: 0, aw: 0 });
  const key = ids.join(',') + '|' + remnants.map((r) => r.id).join(',');
  useLayoutEffect(() => {
    const el = ref.current;
    if (!el) return;
    const measure = () => {
      const kids = Array.from(el.children).filter((c): c is HTMLElement => c instanceof HTMLElement);
      const cards = kids.filter((c) => c.dataset.animal !== undefined);
      const out: number[] = [];
      for (let i = 0; i + 1 < cards.length; i++) {
        const a = cards[i];
        const b = cards[i + 1];
        // neighbours on one line share the bottom edge (the row is bottom-aligned) and follow left to right
        if (Math.abs(a.offsetTop + a.offsetHeight - (b.offsetTop + b.offsetHeight)) > 2 || b.offsetLeft <= a.offsetLeft) out.push(i);
      }
      const next = out.join(',');
      setWrapped((w) => (w === next ? w : next));
      const all = kids.filter((c) => c.dataset.animal !== undefined || c.dataset.remnant !== undefined);
      if (all.length) {
        const l = all[0].offsetLeft;
        const last = all[all.length - 1];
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
  const n = ids.length + remnants.length;
  // with animals the ghost lies just beyond the end card, as wide as the free room there allows (a narrow slot rather
  // than one over the plate); with none it takes the place of the empty row
  const gap = 12;
  const roomAt = p.ghost === 'left' ? edges.l - gap : edges.w - edges.r - gap;
  const gw = Math.round(Math.max(70, Math.min(edges.aw, roomAt)));
  const ghostAt = !p.ghost || !n ? undefined : { width: gw, left: p.ghost === 'left' ? edges.l - gap - gw : edges.r + gap };
  // Continents: a location row is narrow — its ghost slot joins the row at that end instead (the row has room for it)
  const inflow = !!loc && n > 0;
  const ghostIn = p.ghost && inflow ? <div className="ghost-slot inflow" style={{ width: Math.round(Math.max(70, edges.aw * 0.6)) }} aria-hidden><span>{p.ghost === 'left' ? '← сюда' : 'сюда →'}</span></div> : null;
  return (
    <div ref={ref} className={p.className} data-animals={loc ? undefined : pid}>
      {p.ghost === 'left' && ghostIn}
      {ids.map((id, i) => {
        const a = view.animals[id]!;
        // the left one of two neighbours lies over the right one: its pair cards cover the gap
        return p.card(a, pairsOf(view, id, wset), ids.length - i + 1);
      })}
      {p.remnant && remnants.map((r) => p.remnant!(r))}
      {p.ghost === 'right' && ghostIn}
      {p.ghost && !inflow && (
        <div className={`ghost-slot ${n ? 'beyond' : ''}`} style={ghostAt} aria-hidden>
          <span>{n === 0 ? 'Новое животное' : p.ghost === 'left' ? '← сюда' : 'сюда →'}</span>
        </div>
      )}
      {n === 0 && !p.ghost && p.empty}
    </div>
  );
}

/** Where the current sub-turn is played (Continents): that location of the acting player lit, the others dimmed. */
function turnLoc(view: PlayerView, pid: string): Loc | null {
  if (view.phase !== 'feeding' || view.pending || view.feeding.migrating) return null;
  if (view.players[view.current]?.id !== pid) return null;
  return view.feeding.loc ?? null;
}

/**
 * A player's animals: one row, or (Continents) the three location areas. `ghost` — where a new animal would go;
 * `emptyLoc` — what an empty location says.
 */
export function PlayerRows(p: Omit<RowProps, 'ghost'> & { ghost?: { side: 'left' | 'right'; loc: Loc | null } | null; emptyLoc?: ReactNode }) {
  const { view, pid } = p;
  if (!isContinents(view)) return <AnimalRow {...p} ghost={p.ghost?.side ?? null} />;
  const here = turnLoc(view, pid);
  return (
    <div className={`${p.className} loc-rows`} data-animals={pid}>
      {LOCS.map((loc) => {
        const n = rowPairs(view, pid, loc).ids.length + (view.remnants ?? []).filter((r) => r.owner === pid && r.loc === loc).length;
        const ghost = p.ghost && p.ghost.loc === loc ? p.ghost.side : null;
        const cls = ['loc-area', `loc-${loc}`, n || ghost ? '' : 'empty', here ? (here === loc ? 'here' : 'dim') : ''].join(' ');
        return (
          <div key={loc} className={cls} data-loc-area={`${pid}:${loc}`}>
            <AnimalRow view={view} pid={pid} loc={loc} className="loc-row" ghost={ghost} card={p.card} remnant={p.remnant} empty={p.emptyLoc} />
            <div className="loc-band">
              <span>{LOC_NAMES[loc]}</span>
            </div>
          </div>
        );
      })}
    </div>
  );
}
