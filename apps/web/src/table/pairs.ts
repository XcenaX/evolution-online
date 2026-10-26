// Pair traits on the table: a pair card lies on the gap between two neighbouring animals of a row (the engine only
// allows neighbours). Each gap of a row holds its pair cards; a link between animals that are not neighbours (an
// old saved game) is «loose»: each of its animals shows it as a header with the partner's number.
import type { Cid, PlayerView } from '@evo/engine';

export type Link = PlayerView['links'][number];

export interface RowPairs {
  /** The animals of the row, in order. */
  ids: Cid[];
  /** gaps[i]: the pair cards between ids[i] and ids[i + 1], oldest first (it lies lowest). */
  gaps: Link[][];
  /** Links that join animals which are not neighbours. */
  loose: Link[];
}

const cache = new WeakMap<PlayerView, Map<string, RowPairs>>();

export function rowPairs(view: PlayerView, pid: string): RowPairs {
  let m = cache.get(view);
  if (!m) cache.set(view, (m = new Map()));
  let r = m.get(pid);
  if (r) return r;
  const ids = (view.players.find((p) => p.id === pid)?.animals ?? []).filter((id) => view.animals[id]);
  const gaps: Link[][] = ids.slice(1).map(() => []);
  const loose: Link[] = [];
  for (const l of [...view.links].sort((x, y) => x.id - y.id)) {
    const ia = ids.indexOf(l.a);
    const ib = ids.indexOf(l.b);
    if (ia < 0 || ib < 0) continue;
    if (Math.abs(ia - ib) === 1) gaps[Math.min(ia, ib)].push(l);
    else loose.push(l);
  }
  r = { ids, gaps, loose };
  m.set(pid, r);
  return r;
}

/** What one animal of a row carries: the pair cards on its left and right gaps and its loose links. */
export interface AnimalPairs {
  gapL: Link[];
  gapR: Link[];
  loose: Link[];
}

/** `wrapped`: gaps whose two animals ended up on different lines (their pair cards become loose headers). */
export function pairsOf(view: PlayerView, id: Cid, wrapped?: ReadonlySet<number>): AnimalPairs {
  const a = view.animals[id];
  const r = a ? rowPairs(view, a.owner) : { ids: [], gaps: [], loose: [] };
  const i = r.ids.indexOf(id);
  const gl = i > 0 ? r.gaps[i - 1] : [];
  const gr = i >= 0 && i < r.gaps.length ? r.gaps[i] : [];
  const lw = i > 0 && wrapped?.has(i - 1);
  const rw = wrapped?.has(i);
  return {
    gapL: lw ? [] : gl,
    gapR: rw ? [] : gr,
    loose: [...(lw ? gl : []), ...(rw ? gr : []), ...r.loose.filter((l) => l.a === id || l.b === id)],
  };
}

/** Header rows an animal needs in full: its traits, its loose links and the bridge lane over its card. */
export function animalRows(view: PlayerView, id: Cid): number {
  const a = view.animals[id];
  if (!a) return 0;
  const p = pairsOf(view, id);
  return a.traits.length + p.loose.length + Math.max(p.gapL.length, p.gapR.length);
}

/** The most header rows among a player's animals. */
export function playerRows(view: PlayerView, pid: string): number {
  return Math.max(0, ...rowPairs(view, pid).ids.map((id) => animalRows(view, id)));
}
