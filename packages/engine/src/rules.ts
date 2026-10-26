// Read-only rule queries over the game state.
import { CARD_DEFS, TRAITS, type TraitId } from './content';
import type { Animal, Cid, GameState, Link, PlayerState } from './types';

export const has = (a: Animal, t: TraitId): boolean => a.traits.some((x) => x.trait === t);

export function need(a: Animal): number {
  let n = 1;
  for (const t of a.traits) n += TRAITS[t.trait].food;
  return n;
}

/** Fed by red/blue tokens (or hibernating). Yellow fat tokens do not count. */
export const isFed = (a: Animal): boolean => a.hibernating || a.food >= need(a);

export const emptyFat = (a: Animal): number => a.traits.filter((t) => t.trait === 'fatTissue' && !t.fat).length;
export const filledFat = (a: Animal): number => a.traits.filter((t) => t.trait === 'fatTissue' && t.fat).length;

export const linksOf = (s: GameState, id: Cid): Link[] => s.links.filter((l) => l.a === id || l.b === id);
export const other = (l: Link, id: Cid): Cid => (l.a === id ? l.b : l.a);

export const player = (s: GameState, pid: string): PlayerState => {
  const p = s.players.find((x) => x.id === pid);
  if (!p) throw new Error(`unknown player ${pid}`);
  return p;
};

export const seatOf = (s: GameState, pid: string): number => s.players.findIndex((p) => p.id === pid);

/** Number of trait cards touching the animal (pair traits included) — used by scoring and the UI. */
export const traitCount = (s: GameState, a: Animal): number => a.traits.length + linksOf(s, a.id).length;

export const cardTraits = (s: GameState, cid: Cid) => CARD_DEFS[s.cards[cid]].traits;

/** Symbionts that must be fed before this animal may eat. */
const symbiontsOf = (s: GameState, id: Cid): Animal[] =>
  s.links.filter((l) => l.trait === 'symbiosis' && l.b === id).map((l) => s.animals[l.a]);

export function canReceiveFood(s: GameState, a: Animal): boolean {
  if (a.hibernating) return false;
  if (symbiontsOf(s, a.id).some((sym) => !isFed(sym))) return false;
  return !isFed(a) || emptyFat(a) > 0;
}

/** Static check: may this predator attack this target at all (ignoring reactive defences)? */
export function canAttack(s: GameState, pred: Animal, target: Animal): boolean {
  if (pred.id === target.id || !has(pred, 'carnivorous')) return false;
  if (has(target, 'big') && !has(pred, 'big')) return false;
  if (has(target, 'swimming') !== has(pred, 'swimming')) return false;
  if (has(target, 'camouflage') && !has(pred, 'sharpVision')) return false;
  if (has(target, 'burrowing') && isFed(target)) return false;
  if (has(target, 'shy') && target.shyAttacked) return false;
  if (s.links.some((l) => l.trait === 'symbiosis' && l.b === target.id)) return false;
  return true;
}

/** May this carnivore start a hunt now? */
export function canHunt(a: Animal): boolean {
  if (!has(a, 'carnivorous') || a.carnivoreUsed || a.hibernating) return false;
  return !(isFed(a) && emptyFat(a) === 0);
}
