// Read-only rule queries over the game state.
import { CARD_DEFS, TRAITS, type Loc, type TraitId } from './content';
import type { Animal, Attack, Cid, Decision, GameState, Link, PlayerState, TraitOnAnimal } from './types';

/** Neoplasm switches off the traits lying under it (Continents). */
const offByNeoplasm = (a: Animal, i: number): boolean => {
  const n = a.traits.findIndex((x) => x.trait === 'neoplasm');
  return n >= 0 && i < n;
};

/** Trait cards that work now: not under a Neoplasm, and none at all while the animal is paralysed (Cnidocytes). */
export const activeTraits = (a: Animal): TraitOnAnimal[] => (a.paralysed ? [] : a.traits.filter((_, i) => !offByNeoplasm(a, i)));

/** The trait works on the animal (its card lies on it and is not switched off). */
export const has = (a: Animal, t: TraitId): boolean => activeTraits(a).some((x) => x.trait === t);

/** A card with this trait lies on the animal, working or not (for the «no two identical traits» rules). */
export const hasCard = (a: Animal, t: TraitId): boolean => a.traits.some((x) => x.trait === t);

/** This trait card is switched off by a Neoplasm lying above it. */
export const isOff = (a: Animal, cid: Cid): boolean => offByNeoplasm(a, a.traits.findIndex((x) => x.cid === cid));

/** The attack the pending decision is about (a defence), if any. */
export const pendingAttack = (s: { pending: Decision | null }): Attack | null => (s.pending?.kind === 'defense' ? s.pending.attack : null);

export function need(a: Animal): number {
  // a paralysed animal keeps only the base need (Cnidocytes)
  if (a.paralysed) return 1;
  // Trematodes lie between two animals, not on them: their +1 is kept on each animal of the pair
  let n = 1 + (a.pairNeed ?? 0);
  for (const t of activeTraits(a)) n += TRAITS[t.trait].food;
  return n;
}

/** Fed by red/blue tokens (or hibernating). Yellow fat tokens do not count. */
export const isFed = (a: Animal): boolean => a.hibernating || a.food >= need(a);

export const emptyFat = (a: Animal): number => activeTraits(a).filter((t) => t.trait === 'fatTissue' && !t.fat).length;
export const filledFat = (a: Animal): number => activeTraits(a).filter((t) => t.trait === 'fatTissue' && t.fat).length;

export const linksOf = (s: GameState, id: Cid): Link[] => s.links.filter((l) => l.a === id || l.b === id);

/** A pair card works only while neither of its animals is paralysed. */
export const linkActive = (s: GameState, l: Link): boolean => !s.animals[l.a]?.paralysed && !s.animals[l.b]?.paralysed;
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
  s.links.filter((l) => l.trait === 'symbiosis' && l.b === id && linkActive(s, l)).map((l) => s.animals[l.a]);

export function canReceiveFood(s: GameState, a: Animal): boolean {
  if (a.hibernating || a.shelled) return false;
  if (symbiontsOf(s, a.id).some((sym) => !isFed(sym))) return false;
  return !isFed(a) || emptyFat(a) > 0;
}

/** The game is played with the «Время летать» cards. */
export const flyGame = (s: GameState): boolean => (s.sets ?? []).includes('fly');

/** The game is played with the «Континенты» cards: animals live in locations. */
export const continentsGame = (s: GameState): boolean => (s.sets ?? []).includes('continents');

/** Animals in different locations never meet (without the Continents every animal has no location). */
export const sameLocation = (_s: GameState, a: Animal, b: Animal): boolean => a.loc === b.loc;

/** Swims: has Swimming, or lives in the Ocean (every Ocean animal swims by nature). */
export const swims = (a: Animal): boolean => has(a, 'swimming') || a.loc === 'ocean';

/** A player's row in a location (the whole row without the Continents): neighbours are adjacent in it. */
export const rowOf = (s: GameState, pid: string, loc: Loc | undefined): Cid[] => player(s, pid).animals.filter((id) => s.animals[id].loc === loc);

/** Food tokens in the bank of a location (the only bank without the Continents). */
export const foodAt = (s: GameState, loc: Loc | undefined): number => (s.feeding.banks && loc ? s.feeding.banks[loc] : s.feeding.food);

export interface AttackOpts {
  /** Ambush: Burrowing and Shell do not help. */
  ambush?: boolean;
}

/** Static protections of `target` against `pred`: the target traits that each block the attack on their own.
 *  `null` — the attack is impossible whatever is ignored (no carnivore, itself, a swimming predator on land…). */
export function blockers(s: GameState, pred: Animal, target: Animal, o: AttackOpts = {}): TraitId[] | null {
  if (pred.id === target.id || !has(pred, 'carnivorous') || !sameLocation(s, pred, target)) return null;
  // a swimming predator hunts only swimmers: its own limit, no target trait to ignore
  if (swims(pred) && !swims(target)) return null;
  const out: TraitId[] = [];
  if (has(target, 'big') && !has(pred, 'big')) out.push('big');
  if (swims(target) && !swims(pred)) out.push('swimming');
  if (has(target, 'camouflage') && !has(pred, 'sharpVision')) out.push('camouflage');
  if (has(target, 'burrowing') && isFed(target) && !o.ambush) out.push('burrowing');
  if (has(target, 'shy') && target.shyAttacked) out.push('shy');
  if (s.links.some((l) => l.trait === 'symbiosis' && l.b === target.id && linkActive(s, l))) out.push('symbiosis');
  // Herding: safe while the herd here is at least as big as the number of predators here (everybody's)
  if (has(target, 'herding')) {
    const here = Object.values(s.animals).filter((x) => x.loc === target.loc);
    if (here.filter((x) => has(x, 'herding')).length >= here.filter((x) => has(x, 'carnivorous')).length) out.push('herding');
  }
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
  if (has(target, 'cnidocytes')) out.push('cnidocytes');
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
