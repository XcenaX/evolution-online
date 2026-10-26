// What the player is in the middle of choosing, and which animals are valid targets for it.
import { create } from 'zustand';
import type { Cid, Intent, Loc, PlayerView } from '@evo/engine';

export type Selection =
  | { kind: 'none' }
  /** Card preview open: choose a half or «Животным». */
  | { kind: 'card'; cid: Cid }
  /** A trait side chosen: pick its animal(s). */
  | { kind: 'trait'; cid: Cid; side: 0 | 1; first?: Cid }
  /** Feeding: own animal clicked, its actions are shown. */
  | { kind: 'animal'; id: Cid }
  | { kind: 'attack'; predator: Cid }
  /** Intellect: the target is picked, now which of its traits the predator ignores. */
  | { kind: 'intellect'; predator: Cid; target: Cid }
  | { kind: 'piracy'; pirate: Cid }
  /** A Shell from the middle of the table: pick my animal for it. */
  | { kind: 'shell'; card: Cid };

/**
 * `journal`: the journal drawer is open (closed by default, as in ЭСБМ). `ghost`: a «play as an animal» button is
 * hovered — my row shows the empty slot at that end.
 */
export const useSel = create<{ sel: Selection; journal: boolean; ghost: 'left' | 'right' | null; ghostLoc: Loc | null }>(() => ({ sel: { kind: 'none' }, journal: false, ghost: null, ghostLoc: null }));
/** `loc` — Continents: the location whose row gets the ghost slot. */
export const setGhost = (ghost: 'left' | 'right' | null, loc: Loc | null = null) => useSel.setState({ ghost, ghostLoc: ghost ? loc : null });
export const select = (sel: Selection) => useSel.setState({ sel });
export const cancel = () => useSel.setState({ sel: { kind: 'none' } });

/** For every clickable animal: the intents a click on it may lead to. */
export function targetsFor(sel: Selection, legal: Intent[]): Map<Cid, Intent[]> {
  const m = new Map<Cid, Intent[]>();
  const add = (id: Cid, i: Intent) => m.set(id, [...(m.get(id) ?? []), i]);
  for (const i of legal) {
    if (sel.kind === 'trait' && i.t === 'playTrait' && i.cid === sel.cid && i.side === sel.side) {
      if (i.target2 === undefined) add(i.target, i);
      else if (sel.first === undefined) add(i.target, i);
      else if (i.target === sel.first) add(i.target2, i);
    }
    if (sel.kind === 'attack' && i.t === 'attack' && i.predator === sel.predator) add(i.target, i);
    if (sel.kind === 'piracy' && i.t === 'piracy' && i.pirate === sel.pirate) add(i.target, i);
    if (sel.kind === 'shell' && i.t === 'takeShell' && i.card === sel.card) add(i.animal, i);
  }
  return m;
}

/** Intents of the feeding phase that belong to one of my animals (`view`: for Recombination, whose pair it is). */
export function actionsOf(id: Cid, legal: Intent[], view?: PlayerView | null): Intent[] {
  return legal.filter((i) => {
    switch (i.t) {
      case 'migrate':
        return i.animal === id;
      case 'recombine': {
        const l = view?.links.find((x) => x.cid === i.card);
        return !!l && (l.a === id || l.b === id);
      }
      case 'takeFood':
      case 'useFat':
      case 'hibernate':
      case 'graze':
      case 'homeothermy':
      case 'metamorphose':
      case 'specialize':
      case 'takeShell':
        return i.animal === id;
      case 'attack':
        return i.predator === id;
      case 'piracy':
        return i.pirate === id;
      default:
        return false;
    }
  });
}
