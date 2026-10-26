// Read-only rule queries over the game state.
import { CARD_DEFS, TRAITS, type TraitId } from './content';
import type { Animal, Attack, Cid, Decision, GameState, Link, PlayerState } from './types';

export const has = (a: Animal, t: TraitId): boolean => a.traits.some((x) => x.trait === t);

/** The attack the pending decision is about (a defence), if any. */
export const pendingAttack = (s: { pending: Decision | null }): Attack | null => (s.pending?.kind === 'defense' ? s.pending.attack : null);

export function need(a: Animal): number {
  // Trematodes lie between two animals, not on them: their +1 is kept on each animal of the pair
  let n = 1 + (a.pairNeed ?? 0);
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
  if (a.hibernating || a.shelled) return false;
  if (symbiontsOf(s, a.id).some((sym) => !isFed(sym))) return false;
  return !isFed(a) || emptyFat(a) > 0;
}

/** The game is played with the «Время летать» cards. */
export const flyGame = (s: GameState): boolean => (s.sets ?? []).includes('fly');

/** Hook for the Continents expansion: animals in different locations never meet (one location for now). */
export const sameLocation = (_s: GameState, _a: Animal, _b: Animal): boolean => true;

export interface AttackOpts {
  /** Ambush: Burrowing and Shell do not help. */
  ambush?: boolean;
}

/** Static protections of `target` against `pred`: the target traits that each block the attack on their own.
 *  `null` — the attack is impossible whatever is ignored (no carnivore, itself, a swimming predator on land…). */
export function blockers(s: GameState, pred: Animal, target: Animal, o: AttackOpts = {}): TraitId[] | null {
  if (pred.id === target.id || !has(pred, 'carnivorous') || !sameLocation(s, pred, target)) return null;
  // a swimming predator hunts only swimmers: its own limit, no target trait to ignore
  if (has(pred, 'swimming') && !has(target, 'swimming')) return null;
  const out: TraitId[] = [];
  if (has(target, 'big') && !has(pred, 'big')) out.push('big');
  if (has(target, 'swimming') && !has(pred, 'swimming')) out.push('swimming');
  if (has(target, 'camouflage') && !has(pred, 'sharpVision')) out.push('camouflage');
  if (has(target, 'burrowing') && isFed(target) && !o.ambush) out.push('burrowing');
  if (has(target, 'shy') && target.shyAttacked) out.push('shy');
  if (s.links.some((l) => l.trait === 'symbiosis' && l.b === target.id)) out.push('symbiosis');
  // Flight: only a predator with fewer trait cards (pair cards and parasites count on both sides)
  if (has(target, 'flight') && traitCount(s, pred) >= traitCount(s, target)) out.push('flight');
  // hiding in its shell till the end of the turn
  if (target.shelled && !o.ambush) out.push('shell');
  return out;
}

/** Static check: may this predator attack this target at all (ignoring reactive defences)? */
export function canAttack(s: GameState, pred: Animal, target: Animal, o: AttackOpts = {}): boolean {
  return blockers(s, pred, target, o)?.length === 0;
}

/** Defences that act once the attack is on: what Intellect may want to switch off. */
export function reactiveTraits(target: Animal, o: AttackOpts = {}): TraitId[] {
  const out: TraitId[] = [];
  if (has(target, 'running')) out.push('running');
  if (has(target, 'mimicry') && !target.mimicryUsed) out.push('mimicry');
  if (has(target, 'tailLoss')) out.push('tailLoss');
  if (has(target, 'inkCloud') && !target.inkUsed) out.push('inkCloud');
  if (has(target, 'shell') && !o.ambush) out.push('shell');
  if (has(target, 'poisonous')) out.push('poisonous');
  return out;
}

/** Intellect is still available to this predator this turn. */
export const hasIntellect = (a: Animal): boolean => has(a, 'intellect') && !a.intellectUsed;

/** The ways `pred` may attack `target`: the target trait to ignore (null — none). Empty — it cannot.
 *  With Intellect: a lone static protection must be ignored; with none, it may ignore one reactive defence. */
export function attackChoices(s: GameState, pred: Animal, target: Animal, o: AttackOpts & { intellect?: boolean } = {}): (TraitId | null)[] {
  const b = blockers(s, pred, target, o);
  if (!b) return [];
  if (b.length === 0) return o.intellect ? [null, ...reactiveTraits(target, o)] : [null];
  return b.length === 1 && o.intellect ? [b[0]] : [];
}

/** May this carnivore start a hunt now? */
export function canHunt(a: Animal): boolean {
  if (!has(a, 'carnivorous') || a.carnivoreUsed || a.hibernating || a.shelled) return false;
  return !(isFed(a) && emptyFat(a) === 0);
}

/** A face-down Anglerfish that may still turn up: the card is an Anglerfish and nothing lies on it. */
export const isHiddenAngler = (s: GameState, a: Animal): boolean => s.cards[a.id] === 'anglerfish' && traitCount(s, a) === 0;

/** The animal as it will be once turned face up: an Anglerfish is a Carnivore printed on its own card. */
export const asRevealed = (a: Animal): Animal => ({ ...a, traits: [{ cid: a.id, trait: 'carnivorous', innate: true }, ...a.traits] });
