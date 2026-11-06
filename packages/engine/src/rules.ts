// Read-only rule queries over the game state.
import { CARD_DEFS, TRAITS, PLANTS, type Loc, type PlantTraitId, type TraitId } from './content';
import type { Animal, Attack, Cid, Decision, GameState, Link, Plant, PlantBar, PlantIgnore, PlayerState, TraitOnAnimal } from './types';

/** Still with the owner: must a hungry animal that cannot reach any food take a shelter token before its player may
 *  end the sub-turn? Default: yes. Change it here, nowhere else. */
export const HUNGRY_MUST_TAKE_SHELTER = true;

/** Neoplasm switches off the traits lying under it (Continents). */
const offByNeoplasm = (a: Animal, i: number): boolean => {
  const n = a.traits.findIndex((x) => x.trait === 'neoplasm');
  return n >= 0 && i < n;
};

/** Trait cards that work now: not under a Neoplasm, and none at all while the animal is paralysed (Cnidocytes) or
 *  drugged (Officinalis). */
export const activeTraits = (a: Animal): TraitOnAnimal[] => (a.paralysed || a.drugged ? [] : a.traits.filter((_, i) => !offByNeoplasm(a, i)));

/** The trait works on the animal (its card lies on it and is not switched off). */
export const has = (a: Animal, t: TraitId): boolean => activeTraits(a).some((x) => x.trait === t);

/** A card with this trait lies on the animal, working or not (for the «no two identical traits» rules). */
export const hasCard = (a: Animal, t: TraitId): boolean => a.traits.some((x) => x.trait === t);

/** This trait card is switched off by a Neoplasm lying above it. */
export const isOff = (a: Animal, cid: Cid): boolean => offByNeoplasm(a, a.traits.findIndex((x) => x.cid === cid));

/** The attack the pending decision is about (a defence), if any. */
export const pendingAttack = (s: { pending: Decision | null }): Attack | null => (s.pending?.kind === 'defense' ? s.pending.attack : null);

export function need(a: Animal): number {
  // a paralysed or drugged animal keeps only the base need (Cnidocytes, Officinalis)
  if (a.paralysed || a.drugged) return 1;
  // Trematodes lie between two animals, not on them: their +1 is kept on each animal of the pair
  let n = 1 + (a.pairNeed ?? 0);
  for (const t of activeTraits(a)) n += TRAITS[t.trait].food;
  return n;
}

/** Fed by red/blue tokens (or hibernating, or Officinalis). Yellow fat tokens do not count. */
export const isFed = (a: Animal): boolean => a.hibernating || !!a.dosed || a.food >= need(a);

export const emptyFat = (a: Animal): number => activeTraits(a).filter((t) => t.trait === 'fatTissue' && !t.fat).length;
export const filledFat = (a: Animal): number => activeTraits(a).filter((t) => t.trait === 'fatTissue' && t.fat).length;

export const linksOf = (s: GameState, id: Cid): Link[] => s.links.filter((l) => l.a === id || l.b === id);

/** A pair card works only while neither of its animals is paralysed or drugged. */
export const linkActive = (s: GameState, l: Link): boolean => !s.animals[l.a]?.paralysed && !s.animals[l.b]?.paralysed && !s.animals[l.a]?.drugged && !s.animals[l.b]?.drugged;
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

/** The game is played with the «Растения»: food lies on plants. */
export const plantsGame = (s: GameState): boolean => (s.sets ?? []).includes('plants');

export const plantById = (s: GameState, id: number): Plant | undefined => s.plants?.table.find((p) => p.id === id);

/** This trait card lies on the plant (Mycorrhiza does not: see `PlantsState.links`). */
export const plantHas = (p: Plant, t: PlantTraitId): boolean => p.traits.some((x) => x.trait === t);

/** Trait cards of a plant: what Flight compares itself with. A Mycorrhiza is a trait of both its plants (p. 11). */
export const plantCards = (s: GameState, p: Plant): number => p.traits.length + (s.plants?.links.filter((l) => l.a === p.id || l.b === p.id).length ?? 0);

/** Specialization in a game with plants: the plant this animal is bound to. */
export const specPlant = (a: Animal): number | undefined => activeTraits(a).find((t) => t.plant !== undefined)?.plant;

/** What keeps this animal from a plant's food, as the plant stands. `null`: it cannot eat there whatever is ignored. */
export function plantBars(a: Animal, p: Plant): PlantBar[] | null {
  if (a.loc !== p.loc) return null;
  const bound = specPlant(a);
  if (bound !== undefined) return bound === p.id ? [] : null;
  const out: PlantBar[] = [];
  if (has(a, 'carnivorous') && !PLANTS[p.kind].fruit && !plantHas(p, 'proteinRich')) out.push('noFruit');
  if (plantHas(p, 'aquatic') && !swims(a)) out.push('aquatic');
  if (plantHas(p, 'tree') && !has(a, 'big') && !has(a, 'flight')) out.push('tree');
  if (plantHas(p, 'rootVegetable') && !has(a, 'burrowing')) out.push('rootVegetable');
  return out;
}

/** The ways this animal may take a red token from the plant now, as `ignore` values (null: nothing). Empty: it cannot. */
export function plantFoodChoices(s: GameState, a: Animal, p: Plant): (PlantIgnore | null)[] {
  if (p.food <= 0 || !canReceiveFood(s, a)) return [];
  const bars = plantBars(a, p);
  if (!bars) return [];
  // bound by Specialization: all its traits are ignored as the player likes (the counter-attack always is)
  if (specPlant(a) !== undefined) return plantHas(p, 'officinalis') ? [null, 'officinalis'] : [null];
  const intellect = hasIntellect(a);
  if (bars.length > 0) return bars.length === 1 && intellect ? [bars[0]] : [];
  if (!intellect) return [null];
  const out: (PlantIgnore | null)[] = [null];
  if (plantHas(p, 'officinalis')) out.push('officinalis');
  if (p.kind === 'carnivorous' && !p.struck && !a.cover) out.push('counter');
  return out;
}

/** May it take a red token from this plant with nothing ignored? */
export const canEatFrom = (s: GameState, a: Animal, p: Plant): boolean => plantFoodChoices(s, a, p).includes(null);

/** The plants in reach of a location. */
export const plantsAt = (s: GameState, loc: Loc | undefined): Plant[] => s.plants?.table.filter((p) => p.loc === loc) ?? [];

/** A shelter token this animal could take. */
export const coverAt = (s: GameState, a: Animal): boolean => !a.cover && plantsAt(s, a.loc).some((p) => p.covers > 0);

/** It may take food from the bank: bound by Specialization it eats from its plant and nowhere else. */
export const bankOpen = (s: GameState, a: Animal): boolean => foodAt(s, a.loc) > 0 && specPlant(a) === undefined;

/** Must the animal's owner feed it before ending the sub-turn? Nobody has to eat from a Carnivorous plant (Vlad's ruling). */
export function foodDuty(s: GameState, a: Animal): boolean {
  if (bankOpen(s, a) && canReceiveFood(s, a)) return true;
  return plantsAt(s, a.loc).some((p) => p.kind !== 'carnivorous' && plantFoodChoices(s, a, p).length > 0);
}

/** Must a hungry animal take a shelter token? Only when no food at all is in its reach (a fed one never has to, Vlad's ruling). */
export function shelterDuty(s: GameState, a: Animal): boolean {
  if (!HUNGRY_MUST_TAKE_SHELTER || isFed(a) || !coverAt(s, a)) return false;
  return !plantsAt(s, a.loc).some((p) => plantFoodChoices(s, a, p).length > 0) && !bankOpen(s, a);
}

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

/** Trait cards of a predator for Flight: those of the Carnivorous plant when a plant's stand-in attacks (its id is negative). */
const predatorCards = (s: GameState, pred: Animal): number => {
  const p = pred.id < 0 ? plantById(s, -pred.id) : undefined;
  return p ? plantCards(s, p) : traitCount(s, pred);
};

/** Static protections of `target` against `pred`: the target traits that each block the attack on their own.
 *  `null` — the attack is impossible whatever is ignored (no carnivore, itself, a swimming predator on land…). */
export function blockers(s: GameState, pred: Animal, target: Animal, o: AttackOpts = {}): TraitId[] | null {
  // a shelter token stops any attack, Intellect or not
  if (pred.id === target.id || !has(pred, 'carnivorous') || !sameLocation(s, pred, target) || target.cover) return null;
  // a swimming predator hunts only swimmers: its own limit, no target trait to ignore (⚖️ house rule: with Migration it
  // hunts anybody of its location)
  if (swims(pred) && !swims(target) && !has(pred, 'migration')) return null;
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
  if (has(target, 'flight') && predatorCards(s, pred) >= traitCount(s, target)) out.push('flight');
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
export const isHiddenAngler = (s: GameState, a: Animal): boolean => s.cards[a.id] === 'anglerfish' && traitCount(s, a) === 0 && !a.drugged;

/** The animal as it will be once turned face up: an Anglerfish is a Carnivore printed on its own card. */
export const asRevealed = (a: Animal): Animal => ({ ...a, traits: [{ cid: a.id, trait: 'carnivorous', innate: true }, ...a.traits] });
