import type { CardSet, PairTraitId, TraitId } from './content';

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
}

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
  /** Extra food need from hostile pair parasites (Trematode) on this animal: +1 per card. */
  pairNeed?: number;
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
  | { kind: 'ambush'; who: Pid; target: Cid; options: AmbushOption[] };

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
  | { t: 'accept' };

/** An Ambush predator that may attack, and the target traits it may ignore (Intellect; null = none). */
export interface AmbushOption {
  predator: Cid;
  ignores: (TraitId | null)[];
}

/** One step of effect resolution. Effects run from a stack so a reaction window can pause them mid-chain. */
export type Task =
  /** The animal gets a token (and its pair traits fire). */
  | { k: 'gain'; animal: Cid; color: 'red' | 'blue'; fromBank: boolean; via?: TraitId; from?: Cid }
  /** A pair trait of `animal` reacts to the token it just got. */
  | { k: 'link'; link: number; animal: Cid; color: 'red' | 'blue'; fromBank: boolean }
  /** The animal takes a red token from the food bank: reaction windows first, then the token. */
  | { k: 'bank'; animal: Cid; via?: TraitId; from?: Cid }
  /** Ask these players, in order, whether they ambush the animal. */
  | { k: 'ambushAsk'; animal: Cid; seats: Pid[] }
  /** The red token leaves the bank for the animal (if it is still alive and can take it). */
  | { k: 'bankGive'; animal: Cid; via?: TraitId; from?: Cid }
  | { k: 'attack'; atk: Attack }
  /** The first scavenger from seat `start` clockwise gets a blue token. */
  | { k: 'scavenger'; victim: Cid; start: number };

export interface FeedingState {
  /** Food tokens in the food bank. */
  food: number;
  dice: number[];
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
  total: number;
  discard: number;
}

export interface GameState {
  seed: number;
  /** Card sets in the deck (absent in older saves = base only). */
  sets?: CardSet[];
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
  /** Engine work still to do after the pending decision is answered (top = last). Empty between intents. */
  stack?: Task[];
  log: GameEvent[];
  result: { scores: ScoreLine[]; winners: Pid[] } | null;
}

export type Intent =
  /** A new animal goes to the right end of the row, or to the left one with `side: 'left'`. */
  | { t: 'playAnimal'; by: Pid; cid: Cid; side?: 'left' }
  | { t: 'playTrait'; by: Pid; cid: Cid; side: 0 | 1; target: Cid; target2?: Cid }
  | { t: 'pass'; by: Pid }
  | { t: 'takeFood'; by: Pid; animal: Cid }
  /** `ignore`: the target trait Intellect ignores (once per turn); required when that trait alone blocks the attack. */
  | { t: 'attack'; by: Pid; predator: Cid; target: Cid; ignore?: TraitId }
  | { t: 'useFat'; by: Pid; animal: Cid; count: number }
  | { t: 'hibernate'; by: Pid; animal: Cid }
  | { t: 'piracy'; by: Pid; pirate: Cid; target: Cid }
  | { t: 'graze'; by: Pid; animal: Cid }
  | { t: 'homeothermy'; by: Pid; animal: Cid }
  /** Metamorphose: drop a trait card of this animal (`card`, its own or a pair card) and get a blue token. Main action. */
  | { t: 'metamorphose'; by: Pid; animal: Cid; card: Cid }
  /** Specialization A/B: a red token not from the bank. Main action. */
  | { t: 'specialize'; by: Pid; animal: Cid }
  /** Move a Shell card from the middle of the table onto an own animal. Main action. */
  | { t: 'takeShell'; by: Pid; card: Cid; animal: Cid }
  /** Answer to an Ambush window: attack with this predator (optionally ignoring a trait), or `predator: null` to let it eat. */
  | { t: 'ambush'; by: Pid; predator: Cid | null; ignore?: TraitId }
  | { t: 'endTurn'; by: Pid }
  | { t: 'defend'; by: Pid; choice: 'running' | 'accept' | 'shell' | 'ink' }
  /** Reveal the Anglerfish `angler`; it strikes the predator ignoring `ignore`. */
  | { t: 'defend'; by: Pid; choice: 'angler'; angler: Cid; ignore?: TraitId }
  | { t: 'defend'; by: Pid; choice: 'mimicry'; redirect: Cid }
  | { t: 'defend'; by: Pid; choice: 'tailLoss'; card: Cid };

export type GameEvent =
  | { e: 'turnStart'; turn: number; first: Pid; last: boolean }
  | { e: 'phase'; phase: 'development' | 'food' | 'feeding' | 'extinction' }
  /** `via: 'rStrategy'` — born from the deck at the start of the turn, not played from the hand. */
  | { e: 'animalPlayed'; by: Pid; animal: Cid; via?: 'rStrategy'; side?: 'left' }
  | { e: 'traitPlayed'; by: Pid; trait: TraitId; animal: Cid; animal2?: Cid; cid: Cid }
  | { e: 'passed'; by: Pid }
  | { e: 'foodRolled'; dice: number[]; food: number }
  /** `from`: the animal the token came from (link partner, eaten victim, robbed animal); none = the food bank. */
  | { e: 'food'; animal: Cid; color: 'red' | 'blue'; fat: boolean; via?: TraitId; from?: Cid }
  | { e: 'fatUsed'; animal: Cid; count: number }
  | { e: 'grazed'; animal: Cid }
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
  | { e: 'eaten'; predator: Cid; victim: Cid }
  | { e: 'died'; animal: Cid; owner: Pid; reason: 'hunger' | 'poison' }
  | { e: 'dealt'; to: Pid; count: number }
  | { e: 'endTurn'; by: Pid }
  | { e: 'gameOver'; winners: Pid[] };
