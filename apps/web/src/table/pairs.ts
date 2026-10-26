// Pair traits on the table: a pair card lies on the gap between two neighbouring animals of a row. The engine only
// allows neighbours and only one pair card between the same two animals (an animal may still have one with its left
// and one with its right neighbour). A link that breaks this (an old saved game: not neighbours, or a second card on
// a gap) is «loose»: each of its animals shows it as a header with the partner's number.
import type { Cid, Loc, PlayerView } from '@evo/engine';

export type Link = PlayerView['links'][number];

export interface RowPairs {
  /** The animals of the row, in order. */
  ids: Cid[];
  /** gaps[i]: the pair card between ids[i] and ids[i + 1], if any. */
  gaps: (Link | undefined)[];
  /** Links shown as headers on both animals instead. */
  loose: Link[];
}

const cache = new WeakMap<PlayerView, Map<string, RowPairs>>();

/** A player's row (Continents: the row of one location, `loc`; without it — all the player's animals). */
export function rowPairs(view: PlayerView, pid: string, loc?: Loc): RowPairs {
  let m = cache.get(view);
  if (!m) cache.set(view, (m = new Map()));
  const key = loc ? `${pid}|${loc}` : pid;
  let r = m.get(key);
  if (r) return r;
  const ids = (view.players.find((p) => p.id === pid)?.animals ?? []).filter((id) => view.animals[id] && (!loc || view.animals[id]!.loc === loc));
  const gaps: (Link | undefined)[] = ids.slice(1).map(() => undefined);
  const loose: Link[] = [];
  for (const l of [...view.links].sort((x, y) => x.id - y.id)) {
    const ia = ids.indexOf(l.a);
    const ib = ids.indexOf(l.b);
    // Continents: the animals of a pair ended up in different locations (the card is about to go to the discard):
    // a header on each, with the partner's number
    if (loc && (ia < 0) !== (ib < 0) && view.animals[ia < 0 ? l.a : l.b]) {
      loose.push(l);
      continue;
    }
    if (ia < 0 || ib < 0) continue;
    const g = Math.min(ia, ib);
    if (Math.abs(ia - ib) === 1 && !gaps[g]) gaps[g] = l;
    else loose.push(l);
  }
  r = { ids, gaps, loose };
  m.set(key, r);
  return r;
}

/** What one animal of a row carries: the pair cards on its left and right gaps and its loose links. */
export interface AnimalPairs {
  left?: Link;
  right?: Link;
  loose: Link[];
}

/** `wrapped`: gaps whose two animals ended up on different lines (their pair card becomes loose headers). */
export function pairsOf(view: PlayerView, id: Cid, wrapped?: ReadonlySet<number>): AnimalPairs {
  const a = view.animals[id];
  const r = a ? rowPairs(view, a.owner, a.loc) : { ids: [], gaps: [], loose: [] };
  const i = r.ids.indexOf(id);
  const gl = i > 0 ? r.gaps[i - 1] : undefined;
  const gr = i >= 0 && i < r.gaps.length ? r.gaps[i] : undefined;
  const lw = i > 0 && !!wrapped?.has(i - 1);
  const rw = !!wrapped?.has(i);
  const loose = r.loose.filter((l) => l.a === id || l.b === id);
  if (gl && lw) loose.unshift(gl);
  if (gr && rw) loose.unshift(gr);
  return { left: lw ? undefined : gl, right: rw ? undefined : gr, loose };
}

/** Header rows an animal needs in full: its traits, its loose links and the bridge lane over its card. */
export function animalRows(view: PlayerView, id: Cid): number {
  const a = view.animals[id];
  if (!a) return 0;
  const p = pairsOf(view, id);
  return a.traits.length + p.loose.length + (p.left || p.right ? 1 : 0);
}

/** The most header rows among a player's animals (and the trait cards of eaten Regeneration animals). */
export function playerRows(view: PlayerView, pid: string): number {
  const rem = (view.remnants ?? []).filter((r) => r.owner === pid).map((r) => r.traits.length);
  return Math.max(0, ...rowPairs(view, pid).ids.map((id) => animalRows(view, id)), ...rem);
}

/** Cards a player's row(s) hold: the animals and the remnants of eaten Regeneration animals. */
export function rowCards(view: PlayerView, pid: string, loc?: Loc): number {
  return rowPairs(view, pid, loc).ids.length + (view.remnants ?? []).filter((r) => r.owner === pid && (!loc || r.loc === loc)).length;
}
