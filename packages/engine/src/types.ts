import type { CardSet, Loc, PairTraitId, PlantKind, PlantTraitId, TraitId } from './content';

export type Pid = string;
/** Physical card instance id. An animal's id is the cid of the card it was played from. */
export type Cid = number;

export interface TraitOnAnimal {
  cid: Cid;
  trait: TraitId;
  /** Fat tissue only: a yellow token lies on this card. */
  fat?: boolean;
  /** Printed on the animal card itself (a revealed Anglerfish is a Carnivore): `cid` is the animal's own card,
   *  it cannot be dropped and goes away only with the animal. */
  innate?: boolean;
  /** Specialization in a game with plants: the one plant this animal eats from. */
  plant?: number;
}

/** «Растения»: a plant on the table. Its id numbers plants of this game and is no card id. */
export interface Plant {
  id: number;
  kind: PlantKind;
  /** The Parasitic plant is a card of the lizard deck. */
  cid?: Cid;
  /** Red tokens: they stay from turn to turn. */
  food: number;
  /** Shelter tokens lying on it. */
  covers: number;
  /** With the Continents: Laurasia or Gondwana. */
  loc?: Loc;
  /** Trait cards on it (Mycorrhiza lies in `PlantsState.links`). */
  traits: { cid: Cid; trait: PlantTraitId }[];
  /** Parasitic plant: the plant it grows on. */
  host?: number;
  /** Carnivorous plant: already attacked in this feeding phase. */
  struck?: boolean;
  /** Carnivorous plant: ate a Poisonous animal, dies at the extinction. */
  poisoned?: boolean;
  /** Survived the extinction without food: gets one token at the end of the growth phase. */
  rescued?: boolean;
}

/** A Mycorrhiza card between two plants. */
export interface PlantLink {
  cid: Cid;
  a: number;
  b: number;
}

/** Everything of the Plants, in one place: absent in other games. */
export interface PlantsState {
  /** In the order they came into play. */
  table: Plant[];
  /** The plant deck, top first. Hidden: `viewFor` gives only `deckCount`. */
  deck: PlantKind[];
  /** The common discard of plant cards. */
  discard: PlantKind[];
  /** Lizard-deck cards that lay on dead plants: out of the game, nobody's discard. */
  trash: Cid[];
  links: PlantLink[];
  nextId: number;
}

/** What may keep an animal from eating from a plant. `noFruit`: a predator, and the plant has no apple. */
export type PlantBar = 'aquatic' | 'tree' | 'rootVegetable' | 'noFruit';
/** What Intellect or Specialization ignores on a plant: a bar, Officinalis, or the counter-attack. */
export type PlantIgnore = PlantBar | 'officinalis' | 'counter';

export interface Animal {
  id: Cid;
  owner: Pid;
  /** Owner's running number of this animal (1, 2, …) — a stable name for the table: «Ламарк · 2». */
  no?: number;
  traits: TraitOnAnimal[];
  /** Red + blue tokens. Yellow tokens live on fat tissue cards. */
  food: number;
  /** How many of `food` are blue (only matters for display). */
  blue: number;
  // per-turn flags (cleared at the end of the turn)
  hibernating: boolean;
  hibernatedLastTurn: boolean;
  carnivoreUsed: boolean;
  piracyUsed: boolean;
  mimicryUsed: boolean;
  poisoned: boolean;
  /** Grazing: used during the current feeding round. */
  grazingUsed: boolean;
  /** Shy (gift set): attacked this turn, so predators leave it alone. */
  shyAttacked?: boolean;
  /** Homeothermy (gift set): used during the current feeding round. */
  homeoUsed?: boolean;
  // «Время летать» — all per turn
  /** Intellect: the predator already ignored a trait this turn. */
  intellectUsed?: boolean;
  /** Ink cloud: used this turn. */
  inkUsed?: boolean;
  /** Shell: hiding in the shell until the end of the turn — not attackable, takes no red/blue tokens. */
  shelled?: boolean;
  /** Viviparous: gave birth this turn. */
  vivUsed?: boolean;
  /** Specialization: took its token this turn (our house rule: once per feeding phase). */
  specUsed?: boolean;
  /** Extra food need from hostile pair parasites (Trematode) on this animal: +1 per card. */
  pairNeed?: number;
  // «Континенты»
  /** Where the animal lives (Continents games only; absent otherwise). */
  loc?: Loc;
  /** Cnidocytes: attacked a stinging animal — all its traits (pairs included) are off until the next turn, need 1. */
  paralysed?: boolean;
  /** Moved to another location this turn (Migration, Flight or following as a Suckerfish): once per turn. */
  migrated?: boolean;
  /** Rebuilt by Regeneration in this extinction: brings no card at the deal. */
  regenerated?: boolean;
  // «Растения»
  /** A shelter token lies on it till the extinction: nothing can attack it. */
  cover?: boolean;
  /** Officinalis: all its traits are off till the end of the feeding phase. */
  drugged?: boolean;
  /** Officinalis: counts as fed through the extinction, when its traits are back. */
  dosed?: boolean;
  /** Grazing: the plant it took food from in this sub-turn. */
  atePlant?: number;
}

/** Regeneration: the trait cards of an eaten animal, lying in its row until a new animal card is put under them. */
export interface Remnant {
  /** Id of the eaten animal (its card went to the discard). */
  id: Cid;
  owner: Pid;
  no?: number;
  loc?: Loc;
  traits: TraitOnAnimal[];
}

export interface Link {
  id: number;
  cid: Cid;
  trait: PairTraitId;
  /** For symbiosis `a` is the symbiont, `b` is the protected animal. */
  a: Cid;
  b: Cid;
  /** Played by (owner of the card, for the discard pile). */
  owner: Pid;
  /** Fired during the current feeding round. */
  used: boolean;
  /** Recombination: used this turn (once per turn). */
  turnUsed?: boolean;
}

export interface PlayerState {
  id: Pid;
  name: string;
  isBot: boolean;
  hand: Cid[];
  discard: Cid[];
  /** Animal ids in the order they were played. */
  animals: Cid[];
  /** How many animals this player has had so far (numbers new ones). */
  born?: number;
  passed: boolean;
}

export type Phase = 'development' | 'feeding' | 'gameOver';

export interface Attack {
  predator: Cid;
  target: Cid;
  /** Defensive reactions already used against this attack (on the current target). */
  used: ('running' | 'mimicry')[];
  /** A trait of the target that does not work against this attack (Intellect, or the Anglerfish's own strike). */
  ignore?: TraitId;
  /** How the attack began: a hunt in one's own sub-turn (none), an Ambush on a feeding animal, an Anglerfish strike. */
  via?: 'ambush' | 'anglerfish';
  /** A Carnivorous plant attacks: `predator` is minus this plant's id (no animal has such an id). */
  plant?: number;
}

export type Decision =
  /** The target's owner reacts to an attack. */
  | {
      kind: 'defense';
      who: Pid;
      attack: Attack;
      /** What the defender may do right now. */
      options: DefenseOption[];
    }
  /** `target` takes a red token from the bank: may `who` ambush it? Declining is always possible. */
  | { kind: 'ambush'; who: Pid; target: Cid; options: AmbushOption[] }
  /** Continents: `migrant` moves `from` → `to`; which of `who`'s Suckerfish (in `options`) follow it? One at a time, null — none (more). */
  | { kind: 'follow'; who: Pid; migrant: Cid; from: Loc; to: Loc; options: Cid[] }
  /** Regeneration at extinction: which hand card becomes the animal under the remnant `remnant` (viewFor hides the options from others). */
  | { kind: 'regenerate'; who: Pid; remnant: Cid; options: Cid[] }
  /** Carnivorous plant strikes back at `target`: the player to the right of the taker picks the one trait it ignores. */
  | { kind: 'counter'; who: Pid; plant: number; target: Cid; options: TraitId[] }
  /** Honey plant: whose hand `who` draws a random card from. */
  | { kind: 'honey'; who: Pid; animal: Cid; options: Pid[] }
  /** Plants with the Continents: the continents hold as many plants, the First player says where new ones start. */
  | { kind: 'growFirst'; who: Pid };

export type DefenseOption =
  | { t: 'running' }
  | { t: 'mimicry'; targets: Cid[] }
  | { t: 'tailLoss'; cards: Cid[] }
  /** Hide in the shell (not against Ambush). */
  | { t: 'shell' }
  /** Ink cloud: escape, once per turn. */
  | { t: 'ink' }
  /** Reveal this face-down Anglerfish and strike the predator, ignoring one of the listed traits (null = none).
   *  Only the defender sees these options: viewFor strips them for everybody else. */
  | { t: 'angler'; angler: Cid; ignores: (TraitId | null)[] }
  /** A Carnivorous plant attacks: reveal this Anglerfish and take a token from the plant instead. Empty `ignores`: it
   *  cannot reach the plant, the attack goes on. Only the defender sees these options. */
  | { t: 'anglerPlant'; angler: Cid; ignores: (PlantBar | null)[] }
  | { t: 'accept' };

/** An Ambush predator that may attack, and the target traits it may ignore (Intellect; null = none). */
export interface AmbushOption {
  predator: Cid;
  ignores: (TraitId | null)[];
}

/** One step of effect resolution. Effects run from a stack so a reaction window can pause them mid-chain. */
export type Task =
  /** The animal gets a token (and its pair traits fire). `plant`: it comes from this plant. */
  | { k: 'gain'; animal: Cid; color: 'red' | 'blue'; fromBank: boolean; via?: TraitId; from?: Cid; plant?: number }
  /** A pair trait of `animal` reacts to the token it just got. */
  | { k: 'link'; link: number; animal: Cid; color: 'red' | 'blue'; fromBank: boolean; plant?: number }
  /** The animal takes a red token from the food bank or a plant: reaction windows first, then the token.
   *  `settled`: the plant's counter-attack is over (or there is none). */
  | { k: 'bank'; animal: Cid; via?: TraitId; from?: Cid; plant?: number; ignore?: PlantIgnore; settled?: boolean }
  /** Ask these players, in order, whether they ambush the animal. */
  | { k: 'ambushAsk'; animal: Cid; seats: Pid[] }
  /** The red token leaves the bank or the plant for the animal (if it is still alive and can take it). */
  | { k: 'bankGive'; animal: Cid; via?: TraitId; from?: Cid; plant?: number; ignore?: PlantIgnore }
  /** Honey plant: the owner of this animal draws a card from a fuller hand. */
  | { k: 'honey'; animal: Cid }
  | { k: 'attack'; atk: Attack }
  /** The first scavenger from seat `start` clockwise (in the victim's location) gets a blue token. */
  | { k: 'scavenger'; victim: Cid; start: number; loc?: Loc }
  /** Cnidocytes: the predator is paralysed once its attack is over. */
  | { k: 'paralyse'; animal: Cid; by: Cid }
  /** Continents: ask these players, in order, whether their Suckerfish follow the migrant. */
  | { k: 'follow'; migrant: Cid; from: Loc; to: Loc; seats: Pid[] }
  /** Continents: pair cards whose animals ended up apart (other location, or no longer neighbours) go to the discard. */
  | { k: 'pairs' };

export interface FeedingState {
  /** Food tokens in the food bank (Continents: the sum of all three banks). */
  food: number;
  /** Continents: the bank of each location. `food` is kept equal to their sum. */
  banks?: Record<Loc, number>;
  /** All dice of the food roll (Continents: Laurasia's coloured dice first, then Gondwana's). */
  dice: number[];
  /** Continents: the dice per location (the Ocean rolls none). */
  diceAt?: { laurasia: number[]; gondwana: number[] };
  /** Continents: the location the current sub-turn is played in, fixed by its first action. */
  loc?: Loc;
  /** Continents: the current player declared a migration this sub-turn (only more migrations or ending it). */
  migrating?: boolean;
  /** Current player already made the main action (take food / attack / fat) this sub-turn. */
  mainDone: boolean;
  /** Current player did anything at all this sub-turn. */
  acted: boolean;
  /** Consecutive sub-turns that ended with no action at all. */
  idleStreak: number;
}

export interface ScoreLine {
  pid: Pid;
  animals: number;
  traits: number;
  bonus: number;
  /** Continents: +1 per animal in the Ocean. */
  ocean?: number;
  total: number;
  discard: number;
}

export interface GameState {
  seed: number;
  /** Card sets in the deck (absent in older saves = base only). */
  sets?: CardSet[];
  /** Short game: the deck holds half of every kind of card. */
  short?: boolean;
  /** Gambler mode: 12 more Anglerfish, each turning up only when attacked itself. */
  gambler?: boolean;
  rng: number;
  players: PlayerState[];
  /** cid -> card def id */
  cards: Record<Cid, string>;
  deck: Cid[];
  animals: Record<Cid, Animal>;
  links: Link[];
  nextLinkId: number;
  turn: number;
  /** Seat index of the first player this turn. */
  first: number;
  /** Seat index of the player who acts now. */
  current: number;
  lastTurn: boolean;
  phase: Phase;
  feeding: FeedingState;
  pending: Decision | null;
  /** Shell cards waiting in the middle of the table after their animals died (absent in older saves). */
  shells?: Cid[];
  /** Regeneration: trait cards of eaten animals waiting for a new animal card (absent in older saves). */
  remnants?: Remnant[];
  /** «Растения»: the plants and their decks (absent in other games). */
  plants?: PlantsState;
  /** Engine work still to do after the pending decision is answered (top = last). Empty between intents. */
  stack?: Task[];
  log: GameEvent[];
  result: { scores: ScoreLine[]; winners: Pid[] } | null;
}

export type Intent =
  /** A new animal goes to the right end of the row, or to the left one with `side: 'left'`.
   *  Continents: `loc` (Laurasia or Gondwana) is required, the row is that location's row. */
  | { t: 'playAnimal'; by: Pid; cid: Cid; side?: 'left'; loc?: 'laurasia' | 'gondwana' }
  /** `plant`: Specialization in a game with plants names its plant. */
  | { t: 'playTrait'; by: Pid; cid: Cid; side: 0 | 1; target: Cid; target2?: Cid; plant?: number }
  /** Play the plant side of a card on a plant. Mycorrhiza takes two plants (`plant2`); a Parasitic plant grows on `plant`. */
  | { t: 'playPlantTrait'; by: Pid; cid: Cid; plant: number; plant2?: number }
  | { t: 'pass'; by: Pid }
  | { t: 'takeFood'; by: Pid; animal: Cid }
  /** Take a red token from a plant. Main action. `ignore`: what Intellect (once per turn) or Specialization ignores. */
  | { t: 'takePlantFood'; by: Pid; animal: Cid; plant: number; ignore?: PlantIgnore }
  /** Take a shelter token from a plant. Main action. */
  | { t: 'takeCover'; by: Pid; animal: Cid; plant: number }
  /** Direct a Carnivorous plant at an animal. Main action. */
  | { t: 'plantAttack'; by: Pid; plant: number; target: Cid }
  /** Move a red token from the host to this Parasitic plant. Main action. */
  | { t: 'parasiteFeed'; by: Pid; plant: number }
  /** Answer to a `counter` decision. */
  | { t: 'counterIgnore'; by: Pid; trait: TraitId }
  /** Answer to a `honey` decision. */
  | { t: 'honeyFrom'; by: Pid; from: Pid }
  /** Answer to a `growFirst` decision. */
  | { t: 'growFirst'; by: Pid; loc: 'laurasia' | 'gondwana' }
  /** `ignore`: the target trait Intellect ignores (once per turn); required when that trait alone blocks the attack. */
  | { t: 'attack'; by: Pid; predator: Cid; target: Cid; ignore?: TraitId }
  | { t: 'useFat'; by: Pid; animal: Cid; count: number }
  | { t: 'hibernate'; by: Pid; animal: Cid }
  | { t: 'piracy'; by: Pid; pirate: Cid; target: Cid }
  /** `plant`: the token is destroyed on the plant the animal has just eaten from (none: on the bank). */
  | { t: 'graze'; by: Pid; animal: Cid; plant?: number }
  /** `plant`: the token comes from this plant (none: from the bank). */
  | { t: 'homeothermy'; by: Pid; animal: Cid; plant?: number }
  /** Metamorphose: drop a trait card of this animal (`card`, its own or a pair card) and get a blue token. Main action. */
  | { t: 'metamorphose'; by: Pid; animal: Cid; card: Cid }
  /** Specialization A/B: a red token not from the bank. Main action. */
  | { t: 'specialize'; by: Pid; animal: Cid }
  /** Move a Shell card from the middle of the table onto an own animal. Main action. */
  | { t: 'takeShell'; by: Pid; card: Cid; animal: Cid }
  /** Answer to an Ambush window: attack with this predator (optionally ignoring a trait), or `predator: null` to let it eat. */
  | { t: 'ambush'; by: Pid; predator: Cid | null; ignore?: TraitId }
  | { t: 'endTurn'; by: Pid }
  /** Continents: Migration (or Flight with 1–2 traits). The first one declares the migration: the whole sub-turn,
   *  no food and no other traits; more own animals may migrate in the same sub-turn. */
  | { t: 'migrate'; by: Pid; animal: Cid; to: Loc }
  /** Answer to a `follow` decision: this Suckerfish follows the migrant, or `animal: null` — no (more) followers. */
  | { t: 'follow'; by: Pid; animal: Cid | null }
  /** Recombination (free action, once per turn): the pair `card` swaps trait card `cardA` (on link.a) with `cardB` (on link.b). */
  | { t: 'recombine'; by: Pid; card: Cid; cardA: Cid; cardB: Cid }
  /** Answer to a `regenerate` decision: this hand card becomes the animal under the remnant. */
  | { t: 'regenerate'; by: Pid; cid: Cid }
  | { t: 'defend'; by: Pid; choice: 'running' | 'accept' | 'shell' | 'ink' }
  /** Reveal the Anglerfish `angler`; it strikes the predator ignoring `ignore`. */
  | { t: 'defend'; by: Pid; choice: 'angler'; angler: Cid; ignore?: TraitId }
  /** A Carnivorous plant attacks: reveal the Anglerfish `angler`, ignoring `ignore` on the plant. */
  | { t: 'defend'; by: Pid; choice: 'anglerPlant'; angler: Cid; ignore?: PlantBar }
  | { t: 'defend'; by: Pid; choice: 'mimicry'; redirect: Cid }
  | { t: 'defend'; by: Pid; choice: 'tailLoss'; card: Cid };

export type GameEvent =
  | { e: 'turnStart'; turn: number; first: Pid; last: boolean }
  | { e: 'phase'; phase: 'development' | 'food' | 'feeding' | 'extinction' | 'growth' }
  /** `via: 'rStrategy'` — born from the deck at the start of the turn, not played from the hand;
   *  `via: 'newStart'` — Continents: a player left with nothing drew 10 cards and two of them became animals.
   *  `loc` — Continents: where it lies. */
  | { e: 'animalPlayed'; by: Pid; animal: Cid; via?: 'rStrategy' | 'newStart'; side?: 'left'; loc?: Loc }
  | { e: 'traitPlayed'; by: Pid; trait: TraitId; animal: Cid; animal2?: Cid; cid: Cid }
  | { e: 'passed'; by: Pid }
  /** Continents: `banks` per location and `diceAt` (Laurasia — the coloured dice, Gondwana — the white ones). */
  | { e: 'foodRolled'; dice: number[]; food: number; banks?: Record<Loc, number>; diceAt?: { laurasia: number[]; gondwana: number[] } }
  /** `from`: the animal the token came from (link partner, eaten victim, robbed animal); none = the food bank.
   *  `plant`: the plant it came from (a blue token with `plant`: Protein rich). */
  | { e: 'food'; animal: Cid; color: 'red' | 'blue'; fat: boolean; via?: TraitId; from?: Cid; plant?: number }
  | { e: 'fatUsed'; animal: Cid; count: number }
  /** `plant`: the token was destroyed on this plant (none: in the bank). */
  | { e: 'grazed'; animal: Cid; plant?: number }
  | { e: 'hibernated'; animal: Cid }
  | { e: 'stolen'; pirate: Cid; from: Cid; color: 'red' | 'blue' }
  /** `via`: an Ambush or an Anglerfish strike (out of turn); none = a hunt in the owner's sub-turn. */
  | { e: 'attack'; predator: Cid; target: Cid; via?: 'ambush' | 'anglerfish' }
  /** Announces an Ambush right before its `attack` event: `target` was taking a red token. */
  | { e: 'ambush'; predator: Cid; target: Cid }
  /** The predator ignores a trait of the target in this attack. */
  | { e: 'ignored'; predator: Cid; target: Cid; trait: TraitId; via: 'intellect' | 'anglerfish' }
  /** A face-down Anglerfish turned face up (it is a Carnivore now); the attack of `predator` is off. */
  | { e: 'anglerRevealed'; animal: Cid; owner: Pid; predator: Cid }
  /** Hid in the shell: not eaten, no food till the end of the turn; the predator is done for the turn. */
  | { e: 'shellHidden'; animal: Cid; predator: Cid }
  /** Ink cloud: escaped; the predator may attack again in a later sub-turn. */
  | { e: 'ink'; animal: Cid; predator: Cid }
  /** A Shell card left a dead animal for the middle of the table. */
  | { e: 'shellFreed'; card: Cid; from: Cid }
  /** A Shell card moved from the middle of the table onto an animal. */
  | { e: 'shellTaken'; by: Pid; card: Cid; animal: Cid }
  /** Metamorphose: dropped this trait card (a blue token follows as a `food` event). */
  | { e: 'metamorphosed'; animal: Cid; trait: TraitId; card: Cid }
  /** Specialization used (a red token follows as a `food` event). */
  | { e: 'specialized'; animal: Cid; trait: 'specA' | 'specB' }
  /** Viviparous: the top card of the deck became a fed animal next to its parent. `last`: the deck ran out, this turn is the last. */
  | { e: 'born'; by: Pid; parent: Cid; animal: Cid; last?: boolean }
  | { e: 'redirected'; from: Cid; to: Cid }
  | { e: 'ran'; animal: Cid; roll: number; escaped: boolean }
  | { e: 'tailLost'; animal: Cid; trait: TraitId; card: Cid }
  /** `remnant`: the victim had Regeneration — its trait cards stay in the row (see `remnants`).
   *  `plant`: a Carnivorous plant ate it, `predator` is then minus the plant's id. */
  | { e: 'eaten'; predator: Cid; victim: Cid; remnant?: true; plant?: number }
  | { e: 'died'; animal: Cid; owner: Pid; reason: 'hunger' | 'poison' | 'neoplasm' }
  // «Континенты»
  /** Aedificator: `count` red tokens added to the bank of `loc` at the start of feeding. */
  | { e: 'aedificator'; animal: Cid; loc?: Loc; count: number }
  /** A player declares a migration for this sub-turn (the moves follow as `moved`). */
  | { e: 'migration'; by: Pid }
  /** The animal moved to another location (to the right end of that row). `card`: the Swimming card it left in the discard
   *  (`swim: 'dropped'`, going to the Ocean) or took from its owner's discard (`swim: 'taken'`, leaving the Ocean). */
  | { e: 'moved'; animal: Cid; from: Loc; to: Loc; via: 'swimming' | 'migration' | 'flight' | 'suckerfish'; card?: Cid; swim?: 'dropped' | 'taken' }
  /** A pair card went to the discard: its animals ended up in different locations (or no longer neighbours). */
  | { e: 'pairDropped'; card: Cid; trait: PairTraitId; a: Cid; b: Cid }
  /** Neoplasm moved up: `trait` (card `card`) of the animal no longer works. */
  | { e: 'neoplasm'; animal: Cid; trait: TraitId; card: Cid }
  /** Cnidocytes: the predator `animal` is paralysed by `by` until the next turn. */
  | { e: 'paralysed'; animal: Cid; by: Cid }
  /** Recombination: `a` gave `traitA`, `b` gave `traitB`; `dropped` — received duplicates that went to the discard. */
  | { e: 'recombined'; card: Cid; a: Cid; b: Cid; traitA: TraitId; traitB: TraitId; dropped?: { animal: Cid; trait: TraitId; card: Cid }[] }
  /** Regeneration: a new animal card `animal` was put under the remnant of `from` (`fromDeck`: the hand was empty). */
  | { e: 'regenerated'; by: Pid; animal: Cid; from: Cid; fromDeck?: true }
  // «Растения»
  /** A new plant came onto the table. */
  | { e: 'plantNew'; plant: number; kind: PlantKind; loc?: Loc }
  /** A card was played on a plant: `trait` on `plant` (and `plant2`, Mycorrhiza), or a new Parasitic plant `parasite` on `plant`. */
  | { e: 'plantPlayed'; by: Pid; cid: Cid; plant: number; trait?: PlantTraitId; plant2?: number; parasite?: number }
  /** The growth table moved the food of a plant (it may fall). */
  | { e: 'plantGrew'; plant: number; from: number; to: number }
  /** Red tokens came onto a plant: a death (Fungus), a meal (Carnivorous), the end of growth, an Aedificator. */
  | { e: 'plantFood'; plant: number; count: number; via: 'fungi' | 'meal' | 'tail' | 'rescue' | 'aedificator' | 'parasite' }
  /** Shelters refilled in the growth phase. */
  | { e: 'plantCovers'; plant: number; covers: number }
  /** A plant died: `reason` tells why (`food`: nothing on it, `host`: its host died, `poison`: it ate a Poisonous animal). */
  | { e: 'plantDied'; plant: number; kind: PlantKind; reason: 'food' | 'host' | 'poison' }
  /** Specialization lost its plant: the card went to the owner's discard. */
  | { e: 'specDropped'; animal: Cid; card: Cid; trait: TraitId }
  /** The animal took a shelter token. */
  | { e: 'cover'; animal: Cid; plant: number }
  /** Intellect ignored something on a plant. */
  | { e: 'plantIgnored'; animal: Cid; plant: number; what: PlantIgnore }
  /** A Carnivorous plant attacks `target`. `counter`: it strikes back at an animal taking its food; `ignore`: the trait it ignores. */
  | { e: 'plantAttack'; plant: number; target: Cid; by: Pid; counter?: true; ignore?: TraitId }
  /** Officinalis: all traits of the animal are off till the end of the feeding phase. */
  | { e: 'drugged'; animal: Cid; plant: number }
  /** Honey plant: `by` drew a random card from `from`. The card itself is told only by the frames of those who may see it. */
  | { e: 'honey'; by: Pid; from: Pid; animal: Cid }
  /** A token moved from the host to the Parasitic plant. */
  | { e: 'parasiteFed'; plant: number; host: number }
  /** Anglerfish against a Carnivorous plant: `ok` — it took a token and stopped the attack. */
  | { e: 'anglerPlant'; animal: Cid; plant: number; ok: boolean }
  | { e: 'dealt'; to: Pid; count: number }
  | { e: 'endTurn'; by: Pid }
  | { e: 'gameOver'; winners: Pid[] };
