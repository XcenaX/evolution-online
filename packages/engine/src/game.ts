// Game flow: setup, the four phases, intents and their legality.
import {
  CARD_DEFS,
  PLANTS,
  PLANTS_HAND,
  PLANTS_HAND_WITH_CONTINENTS,
  PLANT_DECK,
  PLANT_TABLE,
  PLANT_TRAITS,
  TRAITS,
  buildDeck,
  deckForGame,
  type CardSet,
  type Loc,
  type PairTraitId,
  type PlantKind,
  type TraitId,
} from './content';
import { nextRandom, rollDie, seedFrom, shuffle } from './rng';
import {
  asRevealed,
  attackChoices,
  bankOpen,
  blockers,
  canEatFrom,
  canHunt,
  canReceiveFood,
  cardTraits,
  continentsGame,
  filledFat,
  flyGame,
  foodAt,
  foodDuty,
  has,
  hasCard,
  hasIntellect,
  isFed,
  isHiddenAngler,
  isOff,
  linkActive,
  linksOf,
  need,
  other,
  plantBars,
  plantById,
  plantFoodChoices,
  plantHas,
  plantsAt,
  plantsGame,
  player,
  reactiveTraits,
  rowOf,
  sameLocation,
  seatOf,
  shelterDuty,
  specPlant,
  swims,
  traitCount,
} from './rules';
import type {
  AmbushOption,
  Animal,
  Decision,
  Attack,
  Cid,
  DefenseOption,
  GameEvent,
  GameState,
  Intent,
  Pid,
  Plant,
  PlantBar,
  PlantIgnore,
  Remnant,
  ScoreLine,
  Task,
  TraitOnAnimal,
} from './types';

export class IllegalIntent extends Error {}

/** A game event together with the state right after it: the client plays these one by one. */
export interface Frame {
  e: GameEvent;
  /** State after the event, with an empty log. */
  s: GameState;
}

let recording: Frame[] | null = null;

function emit(s: GameState, e: GameEvent) {
  s.log.push(e);
  if (recording) {
    const { log: _log, ...rest } = s;
    recording.push({ e, s: { ...structuredClone(rest), log: [] } });
  }
}

function record<T>(fn: () => T): { result: T; frames: Frame[] } {
  const prev = recording;
  const frames: Frame[] = [];
  recording = frames;
  try {
    return { result: fn(), frames };
  } finally {
    recording = prev;
  }
}

export function createGameWithFrames(opts: NewGameOptions): { state: GameState; frames: Frame[] } {
  const { result, frames } = record(() => createGame(opts));
  return { state: result, frames };
}

/** Like `apply`, plus the intermediate states after every event the intent caused. */
export function applyWithFrames(state: GameState, intent: Intent): { state: GameState; frames: Frame[] } {
  const { result, frames } = record(() => apply(state, intent));
  return { state: result, frames };
}

export interface NewGameOptions {
  seed: string | number;
  players: { id: Pid; name: string; isBot?: boolean }[];
  /** Card def ids; overrides `sets`. */
  deck?: string[];
  /** Card sets to build the deck from; defaults to the base set. */
  sets?: CardSet[];
  /** Short game: half of every kind of card in the deck. */
  short?: boolean;
  /** Gambler mode: «Время летать» with 12 more Anglerfish, each turning up only when attacked itself. */
  gambler?: boolean;
  /** Cards dealt at the start: 6, 8 with the Plants, or 10 with the Continents. */
  handSize?: number;
  /** The plant deck, top first (for tests); shuffled from `PLANT_DECK` otherwise. */
  plantDeck?: PlantKind[];
}

/** Food bank by player count: [dice, bonus]. 5–8 players follow the «two sets» rule. */
export const FOOD_TABLE: Record<number, [number, number]> = {
  2: [1, 2],
  3: [2, 0],
  4: [2, 2],
  5: [3, 2],
  6: [3, 4],
  7: [4, 2],
  8: [4, 4],
};

/** Continents: the food of each location by player count — Laurasia [coloured dice, bonus], Gondwana [dice, bonus],
 *  the Ocean a fixed number of tokens. */
export const CONTINENTS_FOOD: Record<number, { laurasia: [number, number]; gondwana: [number, number]; ocean: number }> = {
  2: { laurasia: [1, 0], gondwana: [1, 2], ocean: 3 },
  3: { laurasia: [1, 0], gondwana: [2, 0], ocean: 4 },
  4: { laurasia: [1, 2], gondwana: [2, 0], ocean: 5 },
  5: { laurasia: [1, 3], gondwana: [2, 2], ocean: 6 },
  6: { laurasia: [1, 5], gondwana: [2, 3], ocean: 7 },
  7: { laurasia: [2, 2], gondwana: [3, 2], ocean: 8 },
  8: { laurasia: [2, 2], gondwana: [3, 4], ocean: 9 },
};

/** Continents: the two continents a new animal may be played to. */
const CONTINENTS = ['laurasia', 'gondwana'] as const;

export function createGame(opts: NewGameOptions): GameState {
  const n = opts.players.length;
  if (n < 2 || n > 8) throw new Error('2–8 players');
  const seed = seedFrom(opts.seed);
  // the gambler plays with the Anglerfish of «Время летать», so that part is always in
  const asked = opts.sets ?? ['base'];
  const sets: CardSet[] = opts.gambler && !asked.includes('fly') ? [...asked, 'fly'] : asked;
  const defs = [...(opts.deck ?? buildDeck(deckForGame(sets, opts)))];
  const cards: Record<Cid, string> = {};
  const s: GameState = {
    seed,
    sets,
    ...(opts.short ? { short: true } : {}),
    ...(opts.gambler ? { gambler: true } : {}),
    rng: seed,
    players: opts.players.map((p) => ({ id: p.id, name: p.name, isBot: !!p.isBot, hand: [], discard: [], animals: [], passed: false })),
    cards,
    deck: [],
    animals: {},
    links: [],
    nextLinkId: 1,
    turn: 1,
    first: 0,
    current: 0,
    lastTurn: false,
    phase: 'development',
    feeding: { food: 0, dice: [], mainDone: false, acted: false, idleStreak: 0 },
    pending: null,
    log: [],
    result: null,
  };
  // shuffle the definitions before numbering, so a card id never tells which card it is
  shuffle(s, defs).forEach((d, i) => (cards[i + 1] = d));
  s.deck = shuffle(s, Object.keys(cards).map(Number));
  const hand = opts.handSize ?? startingHand(sets);
  for (let k = 0; k < hand; k++) for (const p of s.players) if (s.deck.length) p.hand.push(s.deck.shift()!);
  s.first = Math.floor(nextRandom(s) * n);
  s.lastTurn = s.deck.length === 0;
  if (sets.includes('plants')) setupPlants(s, opts.plantDeck);
  startTurn(s);
  return s;
}

/** Cards in hand at the start of a game. Hand size of the Plants with the Continents is still with the owner: see the constant. */
function startingHand(sets: CardSet[]): number {
  if (sets.includes('plants')) return sets.includes('continents') ? PLANTS_HAND_WITH_CONTINENTS : PLANTS_HAND;
  return sets.includes('continents') ? 10 : 6;
}

/** The plant deck and the first plants: Gondwana first, then the continents in turn (p. 14). */
function setupPlants(s: GameState, deck?: PlantKind[]) {
  const list = deck ? [...deck] : shuffle(s, PLANT_DECK.flatMap(([n, kind]) => Array.from({ length: n }, () => kind)));
  s.plants = { table: [], deck: list, discard: [], trash: [], links: [], nextId: 1 };
  const cont = continentsGame(s);
  for (let i = 0; i < PLANT_TABLE[s.players.length].start; i++) spawnPlant(s, cont ? (i % 2 ? 'laurasia' : 'gondwana') : undefined);
}

/** A new plant off the deck (the common discard is reshuffled when it runs out). False: there are no plants left. */
function spawnPlant(s: GameState, loc: Loc | undefined): boolean {
  const ps = s.plants!;
  if (!ps.deck.length) ps.deck = shuffle(s, ps.discard.splice(0));
  const kind = ps.deck.shift();
  if (!kind) return false;
  const d = PLANTS[kind];
  const p: Plant = { id: ps.nextId++, kind, food: d.start, covers: d.covers, traits: [], ...(loc ? { loc } : {}) };
  ps.table.push(p);
  emit(s, { e: 'plantNew', plant: p.id, kind, ...(loc ? { loc } : {}) });
  return true;
}

export function replay(opts: NewGameOptions, intents: Intent[]): GameState {
  let s = createGame(opts);
  for (const i of intents) s = apply(s, i);
  return s;
}

// ---------------------------------------------------------------------------------------------
// Legal actions

export function legalActions(s: GameState, pid: Pid): Intent[] {
  if (s.phase === 'gameOver') return [];
  if (s.pending) {
    const d = s.pending;
    if (d.who !== pid) return [];
    if (d.kind === 'ambush')
      return [
        ...d.options.flatMap((o) => o.ignores.map((ig): Intent => withIgnore({ t: 'ambush', by: pid, predator: o.predator }, ig))),
        { t: 'ambush', by: pid, predator: null },
      ];
    if (d.kind === 'follow') return [...d.options.map((animal): Intent => ({ t: 'follow', by: pid, animal })), { t: 'follow', by: pid, animal: null }];
    if (d.kind === 'regenerate') return d.options.map((cid): Intent => ({ t: 'regenerate', by: pid, cid }));
    if (d.kind === 'counter') return d.options.map((trait): Intent => ({ t: 'counterIgnore', by: pid, trait }));
    if (d.kind === 'honey') return d.options.map((from): Intent => ({ t: 'honeyFrom', by: pid, from }));
    if (d.kind === 'growFirst') return CONTINENTS.map((loc): Intent => ({ t: 'growFirst', by: pid, loc }));
    return d.options.flatMap((o): Intent[] => {
      if (o.t === 'running' || o.t === 'accept' || o.t === 'shell' || o.t === 'ink') return [{ t: 'defend', by: pid, choice: o.t }];
      if (o.t === 'mimicry') return o.targets.map((redirect) => ({ t: 'defend', by: pid, choice: 'mimicry', redirect }));
      if (o.t === 'angler') return o.ignores.map((ig) => withIgnore({ t: 'defend', by: pid, choice: 'angler', angler: o.angler }, ig));
      if (o.t === 'anglerPlant') return (o.ignores.length ? o.ignores : [null]).map((ig) => withIgnore({ t: 'defend', by: pid, choice: 'anglerPlant', angler: o.angler }, ig) as Intent);
      return o.cards.map((card) => ({ t: 'defend', by: pid, choice: 'tailLoss', card }));
    });
  }
  const p = s.players[s.current];
  if (p.id !== pid) return [];
  if (s.phase === 'development') return developmentActions(s, pid);
  const out = feedingActions(s, pid);
  if (s.feeding.mainDone || !mustTakeFood(s, pid)) out.push({ t: 'endTurn', by: pid });
  return out;
}

/** Adds `ignore` only when there is one, so intents stay comparable by key. */
function withIgnore<T extends object, I extends string>(i: T, ig: I | null | undefined): T & { ignore?: I } {
  return ig ? { ...i, ignore: ig } : i;
}

/** A player's rows: one per location with the Continents, else the single row. */
function rows(s: GameState, pid: Pid): Animal[][] {
  const locs: (Loc | undefined)[] = continentsGame(s) ? ['laurasia', 'gondwana', 'ocean'] : [undefined];
  return locs.map((loc) => rowOf(s, pid, loc).map((id) => s.animals[id]));
}

function developmentActions(s: GameState, pid: Pid): Intent[] {
  const p = player(s, pid);
  const out: Intent[] = [];
  const all = Object.values(s.animals);
  const cont = continentsGame(s);
  for (const cid of p.hand) {
    if (cont)
      for (const loc of CONTINENTS) {
        out.push({ t: 'playAnimal', by: pid, cid, loc });
        if (rowOf(s, pid, loc).length) out.push({ t: 'playAnimal', by: pid, cid, side: 'left', loc });
      }
    else {
      out.push({ t: 'playAnimal', by: pid, cid });
      // pair traits go between neighbours, so where a new animal lies matters
      if (p.animals.length) out.push({ t: 'playAnimal', by: pid, cid, side: 'left' });
    }
    cardTraits(s, cid).forEach((trait, i) => {
      const side = i as 0 | 1;
      const def = TRAITS[trait];
      if (def.animalOnly) return;
      if (def.pair) {
        // a hostile pair (Trematode) goes on two neighbours of another player
        const owners = def.hostile ? s.players.filter((x) => x.id !== pid) : [p];
        for (const o of owners)
          for (const row of rows(s, o.id))
            for (const a of row)
              for (const b of row)
                if (a.id !== b.id && canPlayTrait(s, pid, trait, a, b)) out.push({ t: 'playTrait', by: pid, cid, side, target: a.id, target2: b.id });
      } else {
        for (const a of all) {
          if (!canPlayTrait(s, pid, trait, a)) continue;
          // with plants a Specialization names the plant it binds the animal to
          if (s.plants && (trait === 'specA' || trait === 'specB')) for (const plant of plantsAt(s, a.loc)) out.push({ t: 'playTrait', by: pid, cid, side, target: a.id, plant: plant.id });
          else out.push({ t: 'playTrait', by: pid, cid, side, target: a.id });
        }
      }
    });
    if (s.plants) out.push(...plantPlays(s, pid, cid));
  }
  out.push({ t: 'pass', by: pid });
  return out;
}

/** The ways to play the plant side of this card. */
function plantPlays(s: GameState, pid: Pid, cid: Cid): Intent[] {
  const side = CARD_DEFS[s.cards[cid]].plant;
  if (!side) return [];
  const { table, links } = s.plants!;
  const out: Intent[] = [];
  if (side === 'mycorrhiza') {
    // any two plants of one location; one Mycorrhiza per pair, as with pair traits of animals
    for (let i = 0; i < table.length; i++)
      for (let j = i + 1; j < table.length; j++) {
        const [a, b] = [table[i], table[j]];
        if (a.loc === b.loc && !links.some((l) => (l.a === a.id && l.b === b.id) || (l.a === b.id && l.b === a.id))) out.push({ t: 'playPlantTrait', by: pid, cid, plant: a.id, plant2: b.id });
      }
    return out;
  }
  for (const p of table) if (side === 'parasitic' || !plantHas(p, side)) out.push({ t: 'playPlantTrait', by: pid, cid, plant: p.id });
  return out;
}

/** A pair card may lie between these two: neighbours in one row (one location), and no pair card between them yet. */
function freeGap(s: GameState, a: Animal, b?: Animal): boolean {
  if (!b || a.id === b.id || a.owner !== b.owner || a.loc !== b.loc) return false;
  // a pair card lies between the two animals: they must be neighbours in the row
  const row = rowOf(s, a.owner, a.loc);
  if (Math.abs(row.indexOf(a.id) - row.indexOf(b.id)) !== 1) return false;
  // one pair card per pair of neighbours, whatever the trait (Vlad's ruling; the printed rules forbid only the same one)
  return !s.links.some((l) => (l.a === a.id && l.b === b.id) || (l.a === b.id && l.b === a.id));
}

/** Regeneration: such an animal holds one more trait card at most (pairs count), and none that adds food need. */
function regenAllows(s: GameState, a: Animal, trait: TraitId): boolean {
  if (trait === 'regeneration') {
    const others = [...a.traits.map((t) => t.trait), ...linksOf(s, a.id).map((l) => l.trait)];
    return others.length === 0 || (others.length === 1 && TRAITS[others[0]].food === 0);
  }
  if (!hasCard(a, 'regeneration')) return true;
  return TRAITS[trait].food === 0 && traitCount(s, a) < 2;
}

export function canPlayTrait(s: GameState, pid: Pid, trait: TraitId, a: Animal, b?: Animal): boolean {
  const def = TRAITS[trait];
  if (def.animalOnly) return false;
  if (!regenAllows(s, a, trait) || (b && !regenAllows(s, b, trait))) return false;
  if (def.hostile) {
    if (a.owner === pid) return false;
    if (def.pair) return freeGap(s, a, b);
    return !hasCard(a, trait);
  }
  if (a.owner !== pid && !def.anyOwner) return false;
  if (def.pair) return a.owner === pid && freeGap(s, a, b);
  if (trait !== 'fatTissue' && hasCard(a, trait)) return false;
  // in the Ocean every animal already swims
  if (trait === 'swimming' && a.loc === 'ocean') return false;
  // an animal cannot have Specialization of both types
  if ((trait === 'specA' && hasCard(a, 'specB')) || (trait === 'specB' && hasCard(a, 'specA'))) return false;
  if (trait === 'scavenger' && hasCard(a, 'carnivorous')) return false;
  if (trait === 'carnivorous' && hasCard(a, 'scavenger')) return false;
  return true;
}

/** Must the current player take food (or make another main move)? Continents: once the sub-turn's location is
 *  fixed, only that location counts; before that, any location with food and an animal able to eat it. */
export function mustTakeFood(s: GameState, pid: Pid): boolean {
  const f = s.feeding;
  if (f.mainDone || f.migrating) return false;
  return player(s, pid).animals.some((id) => {
    const a = s.animals[id];
    return (f.loc === undefined || a.loc === f.loc) && (foodDuty(s, a) || shelterDuty(s, a));
  });
}

function feedingActions(s: GameState, pid: Pid): Intent[] {
  const f = s.feeding;
  if (f.migrating) return migrations(s, pid);
  const p = player(s, pid);
  const out: Intent[] = [];
  const mine = p.animals.map((id) => s.animals[id]);
  const all = Object.values(s.animals);
  const cont = continentsGame(s);
  if (!f.mainDone) {
    // piracy is a move of its own, instead of taking food or hunting (Vlad's ruling; the printed rules allow it alongside)
    for (const a of mine)
      if (has(a, 'piracy') && !a.piracyUsed && canReceiveFood(s, a))
        for (const t of all)
          if (t.id !== a.id && t.food > 0 && !isFed(t) && sameLocation(s, a, t)) out.push({ t: 'piracy', by: pid, pirate: a.id, target: t.id });
    for (const a of mine) if (bankOpen(s, a) && canReceiveFood(s, a)) out.push({ t: 'takeFood', by: pid, animal: a.id });
    if (s.plants) out.push(...plantMoves(s, pid, mine));
    for (const a of mine)
      if (canHunt(a))
        for (const t of all)
          for (const ig of attackChoices(s, a, t, { intellect: hasIntellect(a) }))
            out.push(withIgnore({ t: 'attack', by: pid, predator: a.id, target: t.id }, ig));
    for (const a of mine) {
      if (!canReceiveFood(s, a)) continue;
      if (has(a, 'metamorphose')) for (const card of droppable(s, a)) out.push({ t: 'metamorphose', by: pid, animal: a.id, card });
      const spec = specOf(a);
      // with the Continents the two types are one: any other Specialization in the location blocks it;
      // with the Plants it is no food out of nowhere at all, but a bond to one plant
      if (spec && !s.plants && !a.specUsed && !all.some((o) => o.id !== a.id && sameLocation(s, a, o) && (cont ? specOf(o) : has(o, spec)))) out.push({ t: 'specialize', by: pid, animal: a.id });
    }
    for (const card of s.shells ?? []) for (const a of mine) if (canPlayTrait(s, pid, 'shell', a)) out.push({ t: 'takeShell', by: pid, card, animal: a.id });
    for (const a of mine) {
      const room = need(a) - a.food;
      if (a.hibernating || room <= 0) continue;
      for (let c = 1; c <= Math.min(filledFat(a), room); c++) out.push({ t: 'useFat', by: pid, animal: a.id, count: c });
    }
  }
  for (const a of mine) {
    if (has(a, 'grazing') && !a.grazingUsed && foodAt(s, a.loc) > 0) out.push({ t: 'graze', by: pid, animal: a.id });
    if (has(a, 'homeothermy') && !a.homeoUsed && foodAt(s, a.loc) > 0 && canReceiveFood(s, a)) out.push({ t: 'homeothermy', by: pid, animal: a.id });
    if (s.plants) {
      // Grazing: right after eating from a plant, another token of that plant
      const ate = a.atePlant === undefined ? undefined : plantById(s, a.atePlant);
      if (ate && ate.food > 0 && has(a, 'grazing') && !a.grazingUsed) out.push({ t: 'graze', by: pid, animal: a.id, plant: ate.id });
      if (has(a, 'homeothermy') && !a.homeoUsed) for (const p of plantsAt(s, a.loc)) if (canEatFrom(s, a, p)) out.push({ t: 'homeothermy', by: pid, animal: a.id, plant: p.id });
    }
    if (has(a, 'hibernation') && !a.hibernating && !a.hibernatedLastTurn && !s.lastTurn && !isFed(a))
      out.push({ t: 'hibernate', by: pid, animal: a.id });
  }
  out.push(...recombinations(s, pid));
  // Continents: the sub-turn is played in one location — the first action fixes it
  const here = f.loc === undefined ? out : out.filter((i) => intentLoc(s, i) === f.loc);
  // a migration is the whole sub-turn: only before anything else was done
  if (!f.acted && !f.mainDone) here.push(...migrations(s, pid));
  return here;
}

/** The main actions of a game with plants: food and shelter for own animals, and what anyone may do with a plant. */
function plantMoves(s: GameState, pid: Pid, mine: Animal[]): Intent[] {
  const out: Intent[] = [];
  for (const p of s.plants!.table) {
    for (const a of mine) {
      for (const ig of plantFoodChoices(s, a, p)) out.push(withIgnore({ t: 'takePlantFood', by: pid, animal: a.id, plant: p.id }, ig));
      if (p.covers > 0 && !a.cover && a.loc === p.loc) out.push({ t: 'takeCover', by: pid, animal: a.id, plant: p.id });
    }
    if (p.kind === 'carnivorous' && !p.struck) for (const t of Object.values(s.animals)) if (blockers(s, plantPredator(s, p), t)?.length === 0) out.push({ t: 'plantAttack', by: pid, plant: p.id, target: t.id });
    if (p.host !== undefined && p.food < PLANTS.parasitic.max && (plantById(s, p.host)?.food ?? 0) > 1) out.push({ t: 'parasiteFeed', by: pid, plant: p.id });
  }
  return out;
}

/** A Carnivorous plant as the rules see it in an attack: a predator with no other traits, on the plant's location,
 *  played by whoever's sub-turn it is. It lives only for the checks: it is never put in `s.animals`. */
function plantPredator(s: GameState, p: Plant): Animal {
  return { ...newAnimal(-p.id, s.players[s.current].id), traits: [{ cid: 0, trait: 'carnivorous' }], ...(p.loc ? { loc: p.loc } : {}) };
}

/** Continents: the location an own feeding action happens in (the acting animal's). */
function intentLoc(s: GameState, i: Intent): Loc | undefined {
  switch (i.t) {
    case 'plantAttack':
    case 'parasiteFeed':
      return plantById(s, i.plant)?.loc;
    case 'takePlantFood':
    case 'takeCover':
      return s.animals[i.animal].loc;
    case 'attack':
      return s.animals[i.predator].loc;
    case 'piracy':
      return s.animals[i.pirate].loc;
    case 'recombine': {
      const l = s.links.find((x) => x.cid === i.card)!;
      return s.animals[l.a].loc;
    }
    case 'takeFood':
    case 'useFat':
    case 'hibernate':
    case 'graze':
    case 'homeothermy':
    case 'metamorphose':
    case 'specialize':
    case 'takeShell':
      return s.animals[i.animal].loc;
    default:
      return undefined;
  }
}

/** A Swimming card in the owner's discard (the newest one), for an animal leaving the Ocean. */
function swimCardIn(s: GameState, pid: Pid): Cid | undefined {
  const d = player(s, pid).discard;
  for (let i = d.length - 1; i >= 0; i--) if (cardTraits(s, d[i]).includes('swimming')) return d[i];
  return undefined;
}

/** Where this animal may migrate now (Migration, or Flight with 1–2 trait cards; once per turn). */
export function migrationTargets(s: GameState, a: Animal): Loc[] {
  if (!continentsGame(s) || a.migrated || !a.loc) return [];
  const mig = has(a, 'migration');
  const fly = has(a, 'flight') && traitCount(s, a) <= 2;
  if (!mig && !fly) return [];
  const otherContinent: Loc = a.loc === 'laurasia' ? 'gondwana' : 'laurasia';
  // out of the Ocean only with Migration, taking a Swimming card from the owner's discard
  if (a.loc === 'ocean') return mig && swimCardIn(s, a.owner) !== undefined && regenAllows(s, a, 'swimming') ? ['laurasia', 'gondwana'] : [];
  // a swimmer on a continent migrates back to the Ocean or (⚖️ house rule) on to the other continent, keeping its
  // Swimming card; flying, it reaches only the other continent
  if (has(a, 'swimming')) return mig ? ['ocean', otherContinent] : fly ? [otherContinent] : [];
  return [otherContinent];
}

function migrations(s: GameState, pid: Pid): Intent[] {
  const out: Intent[] = [];
  for (const id of player(s, pid).animals) for (const to of migrationTargets(s, s.animals[id])) out.push({ t: 'migrate', by: pid, animal: id, to });
  return out;
}

/** May this Suckerfish follow an animal migrating `from` → `to`? Via the Ocean only swimmers follow. */
function canFollow(s: GameState, a: Animal, from: Loc, to: Loc): boolean {
  if (a.loc !== from || a.migrated || !has(a, 'suckerfish')) return false;
  if (from !== 'ocean' && to !== 'ocean') return true;
  if (!swims(a)) return false;
  return from !== 'ocean' || (swimCardIn(s, a.owner) !== undefined && regenAllows(s, a, 'swimming'));
}

/** Recombination swaps: own pair, once per turn, one unpaired trait card of each animal. */
function recombinations(s: GameState, pid: Pid): Intent[] {
  const out: Intent[] = [];
  for (const l of s.links) {
    if (l.trait !== 'recombination' || l.turnUsed || !linkActive(s, l)) continue;
    const a = s.animals[l.a];
    const b = s.animals[l.b];
    if (!a || !b || a.owner !== pid) continue;
    for (const ta of a.traits)
      for (const tb of b.traits) if (!ta.innate && !tb.innate && swapFits(s, a, b, ta, tb)) out.push({ t: 'recombine', by: pid, card: l.cid, cardA: ta.cid, cardB: tb.cid });
  }
  return out;
}

/** A Regeneration animal must still fit its limit after the swap. */
function swapFits(s: GameState, a: Animal, b: Animal, ta: TraitOnAnimal, tb: TraitOnAnimal): boolean {
  const fits = (x: Animal, give: TraitOnAnimal, get: TraitOnAnimal) => {
    const after = [...x.traits.filter((t) => t !== give).map((t) => t.trait), get.trait];
    if (!after.includes('regeneration')) return true;
    const others = [...after.filter((t) => t !== 'regeneration'), ...linksOf(s, x.id).map((l) => l.trait)];
    return others.length <= 1 && others.every((t) => TRAITS[t].food === 0);
  };
  return fits(a, ta, tb) && fits(b, tb, ta);
}

/** Metamorphose may drop these cards of the animal: its own traits and pair cards that add no food need. */
function droppable(s: GameState, a: Animal): Cid[] {
  return [
    ...a.traits.filter((t) => !t.innate && TRAITS[t.trait].food === 0).map((t) => t.cid),
    ...linksOf(s, a.id).filter((l) => TRAITS[l.trait].food === 0).map((l) => l.cid),
  ];
}

const specOf = (a: Animal): 'specA' | 'specB' | null => (has(a, 'specA') ? 'specA' : has(a, 'specB') ? 'specB' : null);

export const intentKey = (i: Intent): string => JSON.stringify(i, Object.keys(i).sort());

// ---------------------------------------------------------------------------------------------
// Apply

export function apply(state: GameState, intent: Intent): GameState {
  const legal = legalActions(state, intent.by);
  const key = intentKey(intent);
  if (!legal.some((l) => intentKey(l) === key)) throw new IllegalIntent(`illegal: ${key}`);
  const s = structuredClone(state);
  // Continents: the first own action of a sub-turn fixes its location
  if (s.phase === 'feeding' && !s.pending && s.feeding.loc === undefined && continentsGame(s)) {
    const loc = intentLoc(s, intent);
    if (loc) s.feeding.loc = loc;
  }
  switch (intent.t) {
    case 'playAnimal': {
      const p = player(s, intent.by);
      p.hand.splice(p.hand.indexOf(intent.cid), 1);
      addAnimal(s, intent.cid, p.id, intent.side, intent.loc);
      emit(s, { e: 'animalPlayed', by: p.id, animal: intent.cid, side: intent.side, ...(intent.loc ? { loc: intent.loc } : {}) });
      nextDeveloper(s, s.current + 1);
      break;
    }
    case 'playTrait': {
      const p = player(s, intent.by);
      p.hand.splice(p.hand.indexOf(intent.cid), 1);
      const trait = cardTraits(s, intent.cid)[intent.side]!;
      const target = s.animals[intent.target];
      if (TRAITS[trait].pair) {
        s.links.push({ id: s.nextLinkId++, cid: intent.cid, trait: trait as PairTraitId, a: intent.target, b: intent.target2!, owner: p.id, used: false });
        const extra = TRAITS[trait].food;
        if (extra) for (const id of [intent.target, intent.target2!]) s.animals[id].pairNeed = (s.animals[id].pairNeed ?? 0) + extra;
      } else if (trait === 'neoplasm') {
        // a Neoplasm goes under all the other traits of the animal
        target.traits.unshift({ cid: intent.cid, trait });
      } else if (!(trait === 'swimming' && continentsGame(s))) {
        target.traits.push({ cid: intent.cid, trait, ...(intent.plant !== undefined ? { plant: intent.plant } : {}) });
      }
      emit(s, { e: 'traitPlayed', by: p.id, trait, animal: intent.target, animal2: intent.target2, cid: intent.cid });
      if (trait === 'swimming' && continentsGame(s)) {
        // Continents: a swimmer goes to the Ocean at once, the Swimming card to the discard
        p.discard.push(intent.cid);
        moveAnimal(s, target, 'ocean', 'swimming', intent.cid);
        dropApartPairs(s);
      }
      nextDeveloper(s, s.current + 1);
      break;
    }
    case 'playPlantTrait': {
      playPlantCard(s, intent);
      nextDeveloper(s, s.current + 1);
      break;
    }
    case 'pass': {
      s.players[s.current].passed = true;
      emit(s, { e: 'passed', by: intent.by });
      nextDeveloper(s, s.current + 1);
      break;
    }
    case 'takeFood': {
      schedule(s, { k: 'bank', animal: intent.animal });
      markMain(s);
      break;
    }
    case 'takePlantFood': {
      const a = s.animals[intent.animal];
      // Intellect pays for what it ignores; Specialization ignores for free
      if (intent.ignore && specPlant(a) === undefined) {
        a.intellectUsed = true;
        emit(s, { e: 'plantIgnored', animal: a.id, plant: intent.plant, what: intent.ignore });
      }
      schedule(s, { k: 'bank', animal: a.id, plant: intent.plant, ...(intent.ignore ? { ignore: intent.ignore } : {}) });
      markMain(s);
      break;
    }
    case 'takeCover': {
      const a = s.animals[intent.animal];
      plantById(s, intent.plant)!.covers--;
      a.cover = true;
      emit(s, { e: 'cover', animal: a.id, plant: intent.plant });
      markMain(s);
      break;
    }
    case 'parasiteFeed': {
      const p = plantById(s, intent.plant)!;
      const host = plantById(s, p.host!)!;
      host.food--;
      p.food++;
      emit(s, { e: 'parasiteFed', plant: p.id, host: host.id });
      markMain(s);
      break;
    }
    case 'plantAttack': {
      markMain(s);
      const p = plantById(s, intent.plant)!;
      p.struck = true;
      emit(s, { e: 'plantAttack', plant: p.id, target: intent.target, by: intent.by });
      schedule(s, { k: 'attack', atk: { predator: -p.id, target: intent.target, used: [], plant: p.id } });
      break;
    }
    case 'counterIgnore': {
      const d = s.pending as Extract<Decision, { kind: 'counter' }>;
      s.pending = null;
      strikeBack(s, d.plant, d.target, intent.trait);
      break;
    }
    case 'honeyFrom': {
      const d = s.pending as Extract<Decision, { kind: 'honey' }>;
      s.pending = null;
      stealCard(s, d.who, intent.from, d.animal);
      break;
    }
    case 'growFirst': {
      s.pending = null;
      spawnNewPlants(s, intent.loc);
      return s;
    }
    case 'attack': {
      markMain(s);
      const pred = s.animals[intent.predator];
      pred.carnivoreUsed = true;
      emit(s, { e: 'attack', predator: pred.id, target: intent.target });
      if (intent.ignore) {
        pred.intellectUsed = true;
        emit(s, { e: 'ignored', predator: pred.id, target: intent.target, trait: intent.ignore, via: 'intellect' });
      }
      schedule(s, { k: 'attack', atk: withIgnore({ predator: pred.id, target: intent.target, used: [] as Attack['used'] }, intent.ignore) });
      break;
    }
    case 'ambush': {
      const d = s.pending as Extract<Decision, { kind: 'ambush' }>;
      s.pending = null;
      if (intent.predator === null) break;
      const pred = s.animals[intent.predator];
      // the Ambush is this predator's hunt for the turn
      pred.carnivoreUsed = true;
      emit(s, { e: 'ambush', predator: pred.id, target: d.target });
      emit(s, { e: 'attack', predator: pred.id, target: d.target, via: 'ambush' });
      if (intent.ignore) {
        pred.intellectUsed = true;
        emit(s, { e: 'ignored', predator: pred.id, target: d.target, trait: intent.ignore, via: 'intellect' });
      }
      schedule(s, { k: 'attack', atk: withIgnore({ predator: pred.id, target: d.target, used: [] as Attack['used'], via: 'ambush' as const }, intent.ignore) });
      break;
    }
    case 'metamorphose': {
      const a = s.animals[intent.animal];
      const trait = dropCard(s, a, intent.card);
      emit(s, { e: 'metamorphosed', animal: a.id, trait, card: intent.card });
      schedule(s, { k: 'gain', animal: a.id, color: 'blue', fromBank: false, via: 'metamorphose' });
      markMain(s);
      break;
    }
    case 'specialize': {
      const a = s.animals[intent.animal];
      const spec = specOf(a)!;
      a.specUsed = true;
      emit(s, { e: 'specialized', animal: a.id, trait: spec });
      // a red token, but not from the bank: Communication stays silent, nobody can ambush it
      schedule(s, { k: 'gain', animal: a.id, color: 'red', fromBank: false, via: spec });
      markMain(s);
      break;
    }
    case 'takeShell': {
      const shells = s.shells!;
      shells.splice(shells.indexOf(intent.card), 1);
      s.animals[intent.animal].traits.push({ cid: intent.card, trait: 'shell' });
      emit(s, { e: 'shellTaken', by: intent.by, card: intent.card, animal: intent.animal });
      markMain(s);
      break;
    }
    case 'useFat': {
      const a = s.animals[intent.animal];
      const wasFed = isFed(a);
      let left = intent.count;
      for (const t of a.traits) if (left > 0 && t.trait === 'fatTissue' && t.fat && !isOff(a, t.cid)) (t.fat = false), left--;
      a.food += intent.count;
      a.blue += intent.count;
      emit(s, { e: 'fatUsed', animal: a.id, count: intent.count });
      if (!wasFed && isFed(a)) birth(s, a);
      markMain(s);
      break;
    }
    case 'hibernate': {
      s.animals[intent.animal].hibernating = true;
      emit(s, { e: 'hibernated', animal: intent.animal });
      s.feeding.acted = true;
      break;
    }
    case 'piracy': {
      const pirate = s.animals[intent.pirate];
      pirate.piracyUsed = true;
      const victim = s.animals[intent.target];
      // the pirate takes a red token if there is one
      const color = victim.food > victim.blue ? 'red' : 'blue';
      victim.food--;
      if (color === 'blue') victim.blue--;
      emit(s, { e: 'stolen', pirate: pirate.id, from: victim.id, color });
      schedule(s, { k: 'gain', animal: pirate.id, color: 'blue', fromBank: false, via: 'piracy', from: victim.id });
      markMain(s);
      break;
    }
    case 'homeothermy': {
      const a = s.animals[intent.animal];
      a.homeoUsed = true;
      schedule(s, { k: 'bank', animal: a.id, via: 'homeothermy', ...(intent.plant !== undefined ? { plant: intent.plant } : {}) });
      s.feeding.acted = true;
      break;
    }
    case 'graze': {
      const a = s.animals[intent.animal];
      a.grazingUsed = true;
      if (intent.plant !== undefined) {
        plantById(s, intent.plant)!.food--;
        emit(s, { e: 'grazed', animal: intent.animal, plant: intent.plant });
      } else {
        addFood(s, a.loc, -1);
        emit(s, { e: 'grazed', animal: intent.animal });
      }
      s.feeding.acted = true;
      break;
    }
    case 'recombine': {
      recombine(s, intent);
      s.feeding.acted = true;
      break;
    }
    case 'migrate': {
      const f = s.feeding;
      if (!f.migrating) {
        f.migrating = true;
        markMain(s);
        emit(s, { e: 'migration', by: intent.by });
      }
      const a = s.animals[intent.animal];
      const from = a.loc!;
      a.migrated = true;
      moveAnimal(s, a, intent.to, has(a, 'migration') ? 'migration' : 'flight');
      // Suckerfish from the same location may follow: the migrating player first, then clockwise
      const n = s.players.length;
      const start = seatOf(s, intent.by);
      const seats = Array.from({ length: n }, (_, k) => s.players[(start + k) % n].id);
      schedule(s, { k: 'follow', migrant: a.id, from, to: intent.to, seats }, { k: 'pairs' });
      break;
    }
    case 'follow': {
      const d = s.pending as Extract<Decision, { kind: 'follow' }>;
      s.pending = null;
      // the follow task that asked is on top of the stack: ask this player again, or move on to the next one
      const top = s.stack!.at(-1) as Extract<Task, { k: 'follow' }>;
      if (intent.animal === null) top.seats = top.seats.slice(1);
      else {
        const a = s.animals[intent.animal];
        a.migrated = true;
        moveAnimal(s, a, d.to, 'suckerfish');
      }
      break;
    }
    case 'regenerate': {
      const d = s.pending as Extract<Decision, { kind: 'regenerate' }>;
      s.pending = null;
      const p = player(s, intent.by);
      p.hand.splice(p.hand.indexOf(intent.cid), 1);
      rebuild(s, d.remnant, intent.cid, false);
      regenerations(s);
      return s;
    }
    case 'endTurn': {
      emit(s, { e: 'endTurn', by: intent.by });
      endSubturn(s);
      return s;
    }
    case 'defend': {
      const atk = (s.pending as Extract<Decision, { kind: 'defense' }>).attack;
      s.pending = null;
      applyDefense(s, atk, intent);
      break;
    }
  }
  drain(s);
  if (s.phase === 'feeding' && !s.pending) autoAdvance(s);
  return s;
}

/** A card goes onto a plant: a trait, a Mycorrhiza between two plants, or a new Parasitic plant by its host. */
function playPlantCard(s: GameState, i: Extract<Intent, { t: 'playPlantTrait' }>) {
  const hand = player(s, i.by).hand;
  hand.splice(hand.indexOf(i.cid), 1);
  const ps = s.plants!;
  const target = plantById(s, i.plant)!;
  const side = CARD_DEFS[s.cards[i.cid]].plant!;
  if (side === 'parasitic') {
    const p: Plant = { id: ps.nextId++, kind: 'parasitic', cid: i.cid, food: PLANTS.parasitic.start, covers: 0, traits: [], host: target.id, ...(target.loc ? { loc: target.loc } : {}) };
    ps.table.push(p);
    emit(s, { e: 'plantPlayed', by: i.by, cid: i.cid, plant: target.id, parasite: p.id });
  } else if (side === 'mycorrhiza') {
    ps.links.push({ cid: i.cid, a: i.plant, b: i.plant2! });
    emit(s, { e: 'plantPlayed', by: i.by, cid: i.cid, plant: i.plant, plant2: i.plant2, trait: side });
  } else {
    target.traits.push({ cid: i.cid, trait: side });
    // the shelters of Tree and Spiky are there at once (p. 10)
    target.covers += PLANT_TRAITS[side].covers;
    emit(s, { e: 'plantPlayed', by: i.by, cid: i.cid, plant: i.plant, trait: side });
  }
}

/** A new animal: at the right end of its row, at the left one, or at a given index of the player's list (a newborn by its parent). */
function addAnimal(s: GameState, id: Cid, owner: Pid, side?: 'left' | number, loc?: Loc) {
  const p = player(s, owner);
  p.born = (p.born ?? 0) + 1;
  s.animals[id] = { ...newAnimal(id, owner), no: p.born, ...(loc ? { loc } : {}) };
  if (side === 'left') p.animals.unshift(id);
  else if (typeof side === 'number') p.animals.splice(side, 0, id);
  else p.animals.push(id);
}

/** Continents: the animal goes to another location, to the right end of that row. Going to the Ocean it leaves its
 *  Swimming card in the discard; leaving the Ocean it takes one from its owner's discard. Pair cards are checked later. */
function moveAnimal(s: GameState, a: Animal, to: Loc, via: Extract<GameEvent, { e: 'moved' }>['via'], card?: Cid) {
  const p = player(s, a.owner);
  const from = a.loc!;
  a.loc = to;
  p.animals.splice(p.animals.indexOf(a.id), 1);
  p.animals.push(a.id);
  let swim: 'dropped' | 'taken' | undefined = card !== undefined ? 'dropped' : undefined;
  if (to === 'ocean') {
    const t = a.traits.find((x) => x.trait === 'swimming');
    if (t) {
      a.traits.splice(a.traits.indexOf(t), 1);
      p.discard.push(t.cid);
      card = t.cid;
      swim = 'dropped';
    }
  } else if (from === 'ocean') {
    card = swimCardIn(s, a.owner)!;
    p.discard.splice(p.discard.indexOf(card), 1);
    a.traits.push({ cid: card, trait: 'swimming' });
    swim = 'taken';
  }
  emit(s, { e: 'moved', animal: a.id, from, to, via, ...(card !== undefined ? { card, swim } : {}) });
}

/** Pair cards whose animals are no longer neighbours in one location go to the discard of whoever played them. */
function dropApartPairs(s: GameState) {
  for (const l of [...s.links]) {
    const a = s.animals[l.a];
    const b = s.animals[l.b];
    const row = rowOf(s, a.owner, a.loc);
    if (a.loc === b.loc && Math.abs(row.indexOf(a.id) - row.indexOf(b.id)) === 1) continue;
    removeLink(s, l.id);
    emit(s, { e: 'pairDropped', card: l.cid, trait: l.trait, a: l.a, b: l.b });
  }
}

/** Recombination: each animal of the pair gives one trait card to the other; a received duplicate (or a trait the
 *  animal may not have next to another one) goes to the discard. Used-this-turn marks travel with the trait. */
function recombine(s: GameState, i: Extract<Intent, { t: 'recombine' }>) {
  const l = s.links.find((x) => x.cid === i.card)!;
  l.turnUsed = true;
  l.used = true;
  const a = s.animals[l.a];
  const b = s.animals[l.b];
  const ta = a.traits.find((t) => t.cid === i.cardA)!;
  const tb = b.traits.find((t) => t.cid === i.cardB)!;
  a.traits.splice(a.traits.indexOf(ta), 1);
  b.traits.splice(b.traits.indexOf(tb), 1);
  const dropped: { animal: Cid; trait: TraitId; card: Cid }[] = [];
  const put = (from: Animal, to: Animal, t: TraitOnAnimal) => {
    const clash =
      (t.trait !== 'fatTissue' && hasCard(to, t.trait)) ||
      (t.trait === 'scavenger' && hasCard(to, 'carnivorous')) ||
      (t.trait === 'carnivorous' && hasCard(to, 'scavenger')) ||
      (t.trait === 'specA' && hasCard(to, 'specB')) ||
      (t.trait === 'specB' && hasCard(to, 'specA'));
    if (clash) {
      player(s, to.owner).discard.push(t.cid);
      dropped.push({ animal: to.id, trait: t.trait, card: t.cid });
      return;
    }
    // as if just played: on top, a Neoplasm under everything
    if (t.trait === 'neoplasm') to.traits.unshift(t);
    else to.traits.push(t);
    carryUsage(from, to, t.trait);
  };
  put(a, b, ta);
  put(b, a, tb);
  emit(s, { e: 'recombined', card: l.cid, a: a.id, b: b.id, traitA: ta.trait, traitB: tb.trait, ...(dropped.length ? { dropped } : {}) });
}

/** A once-per-turn trait already used by its previous animal stays used on the new one. */
function carryUsage(from: Animal, to: Animal, trait: TraitId) {
  if (trait === 'carnivorous') to.carnivoreUsed ||= from.carnivoreUsed;
  if (trait === 'piracy') to.piracyUsed ||= from.piracyUsed;
  if (trait === 'mimicry') to.mimicryUsed ||= from.mimicryUsed;
  if (trait === 'inkCloud') to.inkUsed ||= !!from.inkUsed;
  if (trait === 'intellect') to.intellectUsed ||= !!from.intellectUsed;
  if (trait === 'viviparous') to.vivUsed ||= !!from.vivUsed;
  if (trait === 'specA' || trait === 'specB') to.specUsed ||= !!from.specUsed;
  if (trait === 'grazing') to.grazingUsed ||= from.grazingUsed;
  if (trait === 'homeothermy') to.homeoUsed ||= !!from.homeoUsed;
  if (trait === 'migration' || trait === 'flight') to.migrated ||= !!from.migrated;
  // the extinction overwrites this flag with the real one, so it blocks Hibernation for this turn only
  if (trait === 'hibernation' && (from.hibernating || from.hibernatedLastTurn)) to.hibernatedLastTurn = true;
}

/** Drop a trait card of the animal (its own trait or a pair card) to the discard; returns the trait. */
function dropCard(s: GameState, a: Animal, cid: Cid): TraitId {
  const idx = a.traits.findIndex((t) => t.cid === cid);
  if (idx >= 0) {
    const trait = a.traits[idx].trait;
    a.traits.splice(idx, 1);
    player(s, a.owner).discard.push(cid);
    return trait;
  }
  const link = s.links.find((l) => l.cid === cid)!;
  removeLink(s, link.id);
  return link.trait;
}

/** Viviparous: once fed, the top card of the deck becomes a new fed animal next to its parent (in its location). */
function birth(s: GameState, parent: Animal) {
  if (!has(parent, 'viviparous') || parent.vivUsed || !s.deck.length) return;
  parent.vivUsed = true;
  const cid = s.deck.shift()!;
  const all = player(s, parent.owner).animals;
  const row = rowOf(s, parent.owner, parent.loc);
  const i = row.indexOf(parent.id);
  const linked = (x: Cid, y: Cid | undefined) => y !== undefined && s.links.some((l) => (l.a === x && l.b === y) || (l.a === y && l.b === x));
  // to the right of the parent; a pair card there would be torn apart, so then to its left, else at the end of the row
  const at = !linked(parent.id, row[i + 1]) ? all.indexOf(parent.id) + 1 : !linked(parent.id, row[i - 1]) ? all.indexOf(parent.id) : all.length;
  addAnimal(s, cid, parent.owner, at, parent.loc);
  // fed this turn: a blue token marks it, as at the table
  const baby = s.animals[cid];
  baby.food = 1;
  baby.blue = 1;
  // the deck ran out: this turn is the last one, and Hibernation no longer feeds anybody
  const last = s.deck.length === 0 && !s.lastTurn;
  if (last) {
    s.lastTurn = true;
    for (const a of Object.values(s.animals)) a.hibernating = false;
  }
  emit(s, { e: 'born', by: parent.owner, parent: parent.id, animal: cid, ...(last ? { last } : {}) });
}

function newAnimal(id: Cid, owner: Pid): Animal {
  return {
    id,
    owner,
    traits: [],
    food: 0,
    blue: 0,
    hibernating: false,
    hibernatedLastTurn: false,
    carnivoreUsed: false,
    piracyUsed: false,
    mimicryUsed: false,
    poisoned: false,
    grazingUsed: false,
  };
}

function markMain(s: GameState) {
  s.feeding.mainDone = true;
  s.feeding.acted = true;
}

/** Change the bank of a location (the only bank without the Continents); `food` stays the total. */
function addFood(s: GameState, loc: Loc | undefined, d: number) {
  const f = s.feeding;
  if (f.banks && loc) f.banks[loc] += d;
  f.food += d;
}

// ---------------------------------------------------------------------------------------------
// Turn structure

function startTurn(s: GameState) {
  s.phase = 'development';
  for (const p of s.players) p.passed = false;
  const n = s.players.length;
  const breeders = Array.from({ length: n }, (_, k) => s.players[(s.first + k) % n]).flatMap((p) =>
    p.animals.filter((id) => has(s.animals[id], 'rStrategy')).map((id) => ({ p, loc: s.animals[id].loc })),
  );
  // newborns may empty the deck: then this very turn is the last one
  if (breeders.length && s.deck.length <= breeders.length * 2) s.lastTurn = true;
  emit(s, { e: 'turnStart', turn: s.turn, first: s.players[s.first].id, last: s.lastTurn });
  // r-strategy: two top cards of the deck become new animals of the owner (Continents: in the parent's location)
  for (const { p, loc } of breeders)
    for (let k = 0; k < 2 && s.deck.length; k++) {
      const cid = s.deck.shift()!;
      addAnimal(s, cid, p.id, undefined, loc);
      emit(s, { e: 'animalPlayed', by: p.id, animal: cid, via: 'rStrategy', ...(loc ? { loc } : {}) });
    }
  emit(s, { e: 'phase', phase: 'development' });
  nextDeveloper(s, s.first);
}

/** Hand the development phase to the next player (from seat `from`) who has not passed. */
function nextDeveloper(s: GameState, from: number) {
  const n = s.players.length;
  for (let k = 0; k < n; k++) {
    const idx = (from + k) % n;
    const p = s.players[idx];
    if (p.passed) continue;
    if (p.hand.length === 0) {
      p.passed = true;
      emit(s, { e: 'passed', by: p.id });
      continue;
    }
    s.current = idx;
    return;
  }
  startFeeding(s);
}

/** Neoplasm, at the start of the food phase: it swaps with the trait right above it (that one stops working);
 *  with nothing left above, the animal dies. */
function neoplasmTick(s: GameState) {
  const n = s.players.length;
  for (let k = 0; k < n; k++)
    for (const id of [...s.players[(s.first + k) % n].animals]) {
      const a = s.animals[id];
      const i = a.traits.findIndex((t) => t.trait === 'neoplasm');
      if (i < 0) continue;
      if (i + 1 < a.traits.length) {
        const above = a.traits[i + 1];
        a.traits[i + 1] = a.traits[i];
        a.traits[i] = above;
        emit(s, { e: 'neoplasm', animal: a.id, trait: above.trait, card: above.cid });
      }
      if (a.traits.findIndex((t) => t.trait === 'neoplasm') === a.traits.length - 1) {
        const freed = killAnimal(s, a);
        emit(s, { e: 'died', animal: a.id, owner: a.owner, reason: 'neoplasm' });
        for (const card of freed) emit(s, { e: 'shellFreed', card, from: a.id });
        fungusFeeds(s);
      }
    }
}

function startFeeding(s: GameState) {
  const plants = plantsGame(s);
  // no dice with the Plants: that phase is skipped (a Neoplasm still ticks at this moment)
  if (!plants) emit(s, { e: 'phase', phase: 'food' });
  neoplasmTick(s);
  const n = s.players.length;
  const roll = (dice: number) => Array.from({ length: dice }, () => rollDie(s));
  const sum = (xs: number[]) => xs.reduce((x, y) => x + y, 0);
  if (plants) {
    // food lies on the plants; only the Ocean keeps its bank (p. 14)
    const ocean = continentsGame(s) ? CONTINENTS_FOOD[n].ocean : 0;
    s.feeding = { food: ocean, dice: [], mainDone: false, acted: false, idleStreak: 0 };
    if (continentsGame(s)) {
      s.feeding.banks = { laurasia: 0, gondwana: 0, ocean };
      emit(s, { e: 'foodRolled', dice: [], food: ocean, banks: { ...s.feeding.banks } });
    }
  } else if (continentsGame(s)) {
    const t = CONTINENTS_FOOD[n];
    const diceAt = { laurasia: roll(t.laurasia[0]), gondwana: roll(t.gondwana[0]) };
    const banks: Record<Loc, number> = { laurasia: sum(diceAt.laurasia) + t.laurasia[1], gondwana: sum(diceAt.gondwana) + t.gondwana[1], ocean: t.ocean };
    const dice = [...diceAt.laurasia, ...diceAt.gondwana];
    const food = banks.laurasia + banks.gondwana + banks.ocean;
    s.feeding = { food, banks, dice, diceAt, mainDone: false, acted: false, idleStreak: 0 };
    emit(s, { e: 'foodRolled', dice, food, banks: { ...banks }, diceAt: structuredClone(diceAt) });
  } else {
    const [dice, bonus] = FOOD_TABLE[n];
    const rolls = roll(dice);
    const food = sum(rolls) + bonus;
    s.feeding = { food, dice: rolls, mainDone: false, acted: false, idleStreak: 0 };
    emit(s, { e: 'foodRolled', dice: rolls, food });
  }
  // Aedificator: two more red tokens in its location's bank
  for (let k = 0; k < n; k++)
    for (const id of s.players[(s.first + k) % n].animals) {
      const a = s.animals[id];
      if (!has(a, 'aedificator')) continue;
      // with the Plants it feeds the plants in the growth phase; only the Ocean has a bank to add to
      if (plants && a.loc !== 'ocean') continue;
      addFood(s, a.loc, 2);
      emit(s, { e: 'aedificator', animal: a.id, count: 2, ...(a.loc ? { loc: a.loc } : {}) });
    }
  s.phase = 'feeding';
  emit(s, { e: 'phase', phase: 'feeding' });
  beginSubturn(s, s.first);
  autoAdvance(s);
}

function beginSubturn(s: GameState, idx: number) {
  s.current = idx % s.players.length;
  s.feeding.mainDone = false;
  s.feeding.acted = false;
  delete s.feeding.loc;
  delete s.feeding.migrating;
  for (const l of s.links) l.used = false;
  for (const id of s.players[s.current].animals) {
    s.animals[id].grazingUsed = s.animals[id].homeoUsed = false;
    delete s.animals[id].atePlant;
  }
}

function endSubturn(s: GameState) {
  s.feeding.idleStreak = s.feeding.acted ? 0 : s.feeding.idleStreak + 1;
  if (s.feeding.idleStreak >= s.players.length) return extinction(s);
  beginSubturn(s, s.current + 1);
  autoAdvance(s);
}

/** Skip sub-turns where the player has nothing (more) to do. */
function autoAdvance(s: GameState) {
  while (s.phase === 'feeding' && !s.pending) {
    const pid = s.players[s.current].id;
    if (feedingActions(s, pid).length > 0) return;
    // nothing left to do: close the sub-turn
    s.feeding.idleStreak = s.feeding.acted ? 0 : s.feeding.idleStreak + 1;
    if (s.feeding.idleStreak >= s.players.length) return extinction(s);
    beginSubturn(s, s.current + 1);
  }
}

// ---------------------------------------------------------------------------------------------
// Effect stack

/** Queue tasks to run next, in the given order (before anything queued earlier). */
function schedule(s: GameState, ...tasks: Task[]) {
  const st = (s.stack ??= []);
  for (let i = tasks.length - 1; i >= 0; i--) st.push(tasks[i]);
}

/** Run queued effects until they are done or a decision is needed. */
function drain(s: GameState) {
  while (s.stack?.length && !s.pending) exec(s, s.stack.pop()!);
}

function exec(s: GameState, t: Task) {
  switch (t.k) {
    case 'gain':
      return giveToken(s, t);
    case 'link':
      return fireLink(s, t);
    case 'bank': {
      const a = s.animals[t.animal];
      if (!a) return;
      // a Carnivorous plant strikes back first; the animal goes on with its meal if it lives
      if (t.plant !== undefined && !t.settled && counterAttack(s, t)) return;
      // everybody else may react to an animal taking food from the bank (Ambush), clockwise from its owner
      const n = s.players.length;
      const start = seatOf(s, a.owner);
      const seats = Array.from({ length: n - 1 }, (_, k) => s.players[(start + 1 + k) % n].id);
      const plant = t.plant !== undefined ? { plant: t.plant, ...(t.ignore ? { ignore: t.ignore } : {}) } : {};
      return schedule(s, { k: 'ambushAsk', animal: a.id, seats }, { k: 'bankGive', animal: a.id, via: t.via, from: t.from, ...plant });
    }
    case 'ambushAsk':
      return askAmbush(s, t);
    case 'bankGive': {
      const a = s.animals[t.animal];
      if (t.plant !== undefined) return eatFromPlant(s, t);
      if (!a || foodAt(s, a.loc) <= 0 || !canReceiveFood(s, a)) return;
      addFood(s, a.loc, -1);
      return giveToken(s, { k: 'gain', animal: a.id, color: 'red', fromBank: true, via: t.via, from: t.from });
    }
    case 'attack':
      return resolveAttack(s, t.atk);
    case 'scavenger': {
      // one scavenger in the whole game (in the victim's location) gets a blue token, from the predator's owner clockwise
      const n = s.players.length;
      for (let k = 0; k < n; k++) {
        const p = s.players[(t.start + k) % n];
        const sc = p.animals.map((id) => s.animals[id]).find((a) => a.loc === t.loc && has(a, 'scavenger') && canReceiveFood(s, a));
        if (sc) return schedule(s, { k: 'gain', animal: sc.id, color: 'blue', fromBank: false, via: 'scavenger', from: t.victim });
      }
      return;
    }
    case 'paralyse': {
      const a = s.animals[t.animal];
      if (!a || a.paralysed) return;
      a.paralysed = true;
      emit(s, { e: 'paralysed', animal: a.id, by: t.by });
      return;
    }
    case 'follow':
      return askFollow(s, t);
    case 'pairs':
      return dropApartPairs(s);
    case 'honey':
      return honey(s, t.animal);
  }
}

/** The red token leaves the plant for the animal, and what the plant is does its work. */
function eatFromPlant(s: GameState, t: Extract<Task, { k: 'bankGive' }>) {
  const a = s.animals[t.animal];
  const p = plantById(s, t.plant!);
  if (!a || !p || p.food <= 0 || !canReceiveFood(s, a)) return;
  p.food--;
  // what comes after the token and the pair traits it wakes: these run last
  const after: Task[] = [];
  if (plantHas(p, 'proteinRich')) after.push({ k: 'gain', animal: a.id, color: 'blue', fromBank: false, plant: p.id });
  if (plantHas(p, 'honey')) after.push({ k: 'honey', animal: a.id });
  schedule(s, ...after);
  if (has(a, 'grazing')) a.atePlant = p.id;
  giveToken(s, { k: 'gain', animal: a.id, color: 'red', fromBank: true, via: t.via, from: t.from, plant: p.id });
  if (plantHas(p, 'officinalis') && t.ignore !== 'officinalis') {
    a.drugged = a.dosed = true;
    emit(s, { e: 'drugged', animal: a.id, plant: p.id });
  }
}

/** Honey plant: the owner draws from a fuller hand; several such players — the owner picks. */
function honey(s: GameState, animal: Cid) {
  const a = s.animals[animal];
  if (!a) return;
  const mine = player(s, a.owner).hand.length;
  const n = s.players.length;
  const seat = seatOf(s, a.owner);
  const options = Array.from({ length: n - 1 }, (_, k) => s.players[(seat + 1 + k) % n]).filter((p) => p.hand.length > mine).map((p) => p.id);
  if (options.length === 1) stealCard(s, a.owner, options[0], animal);
  else if (options.length > 1) s.pending = { kind: 'honey', who: a.owner, animal, options };
}

function stealCard(s: GameState, by: Pid, from: Pid, animal: Cid) {
  const hand = player(s, from).hand;
  const [cid] = hand.splice(Math.floor(nextRandom(s) * hand.length), 1);
  player(s, by).hand.push(cid);
  // the event names no card: everybody sees it
  emit(s, { e: 'honey', by, from, animal });
}

/** Red tokens come onto a plant, up to its maximum (the Golden rule). */
function feedPlant(s: GameState, p: Plant, count: number, via: Extract<GameEvent, { e: 'plantFood' }>['via']) {
  const to = Math.min(PLANTS[p.kind].max, p.food + count);
  if (to === p.food) return;
  const got = to - p.food;
  p.food = to;
  emit(s, { e: 'plantFood', plant: p.id, count: got, via });
}

/** An animal died, however: every Fungus gets a token. */
function fungusFeeds(s: GameState) {
  for (const p of s.plants?.table ?? []) if (p.kind === 'fungi') feedPlant(s, p, 1, 'fungi');
}

/** A Carnivorous plant strikes back at the animal taking its food. True: the meal waits for the attack. */
function counterAttack(s: GameState, t: Extract<Task, { k: 'bank' }>): boolean {
  const p = plantById(s, t.plant!);
  const a = s.animals[t.animal];
  if (!p || p.kind !== 'carnivorous' || p.struck || t.ignore === 'counter' || specPlant(a) !== undefined) return false;
  const shields = blockers(s, plantPredator(s, p), a);
  // two static defences stop it, and then it has not attacked at all
  if (!shields || shields.length > 1) return false;
  p.struck = true;
  schedule(s, { ...t, settled: true });
  const n = s.players.length;
  const right = s.players[(s.current + n - 1) % n].id;
  const options = shields.length ? shields : reactiveTraits(a);
  if (options.length > 1) s.pending = { kind: 'counter', who: right, plant: p.id, target: a.id, options };
  else strikeBack(s, p.id, a.id, options[0]);
  return true;
}

function strikeBack(s: GameState, plant: number, target: Cid, ignore: TraitId | undefined) {
  emit(s, { e: 'plantAttack', plant, target, by: s.players[s.current].id, counter: true, ...(ignore ? { ignore } : {}) });
  schedule(s, { k: 'attack', atk: withIgnore({ predator: -plant, target, used: [] as Attack['used'], plant }, ignore) });
}

/** Suckerfish windows: the next player (in the task's order) with Suckerfish able to follow the migrant decides. */
function askFollow(s: GameState, t: Extract<Task, { k: 'follow' }>) {
  if (!s.animals[t.migrant]) return;
  const seats = [...t.seats];
  while (seats.length) {
    const pid = seats[0];
    const options = player(s, pid).animals.filter((id) => id !== t.migrant && canFollow(s, s.animals[id], t.from, t.to));
    if (options.length) {
      // asked again after each follower; `follow: null` moves on to the next player
      schedule(s, { ...t, seats });
      s.pending = { kind: 'follow', who: pid, migrant: t.migrant, from: t.from, to: t.to, options };
      return;
    }
    seats.shift();
  }
}

// ---------------------------------------------------------------------------------------------
// Food

function giveToken(s: GameState, t: Extract<Task, { k: 'gain' }>) {
  const a = s.animals[t.animal];
  if (!a || !canReceiveFood(s, a)) return;
  let fat = false;
  const wasFed = isFed(a);
  if (!wasFed) {
    a.food++;
    if (t.color === 'blue') a.blue++;
  } else {
    a.traits.find((x) => x.trait === 'fatTissue' && !x.fat && !isOff(a, x.cid))!.fat = true;
    fat = true;
  }
  const plant = t.plant !== undefined ? { plant: t.plant } : {};
  emit(s, { e: 'food', animal: a.id, color: t.color, fat, via: t.via, from: t.from, ...plant });
  if (!wasFed && isFed(a)) birth(s, a);
  // pair traits react one after another, each chain to its end (in the order the pairs were played)
  schedule(s, ...linksOf(s, a.id).map((l): Task => ({ k: 'link', link: l.id, animal: a.id, color: t.color, fromBank: t.fromBank, ...plant })));
}

function fireLink(s: GameState, t: Extract<Task, { k: 'link' }>) {
  const l = s.links.find((x) => x.id === t.link);
  if (!l || l.used || !s.animals[t.animal] || !linkActive(s, l)) return;
  const o = s.animals[other(l, t.animal)];
  if (!o) return;
  if (l.trait === 'communication' && t.color === 'red' && t.fromBank) {
    const p = t.plant !== undefined ? plantById(s, t.plant) : undefined;
    // from a plant: another token of that same plant, if the partner may eat from it
    if (p ? canEatFrom(s, o, p) : foodAt(s, o.loc) > 0 && canReceiveFood(s, o)) {
      l.used = true;
      schedule(s, { k: 'bank', animal: o.id, via: 'communication', from: t.animal, ...(p ? { plant: p.id } : {}) });
    }
  } else if (l.trait === 'cooperation') {
    if (canReceiveFood(s, o)) {
      l.used = true;
      schedule(s, { k: 'gain', animal: o.id, color: 'blue', fromBank: false, via: 'cooperation', from: t.animal });
    }
  }
}

/** Ambush windows: the next player (in the task's order) with an Ambush predator able to attack the animal decides. */
function askAmbush(s: GameState, t: Extract<Task, { k: 'ambushAsk' }>) {
  const victim = s.animals[t.animal];
  if (!victim) return;
  const seats = [...t.seats];
  while (seats.length) {
    const pid = seats.shift()!;
    const options: AmbushOption[] = player(s, pid)
      .animals.map((id) => s.animals[id])
      .filter((a) => has(a, 'ambush') && canHunt(a))
      .map((a) => ({ predator: a.id, ignores: attackChoices(s, a, victim, { intellect: hasIntellect(a), ambush: true }) }))
      .filter((o) => o.ignores.length > 0);
    if (options.length) {
      // after this player, the rest are asked in turn (if the animal is still there)
      schedule(s, { k: 'ambushAsk', animal: victim.id, seats });
      s.pending = { kind: 'ambush', who: pid, target: victim.id, options };
      return;
    }
  }
}

// ---------------------------------------------------------------------------------------------
// Attacks

/** Who attacks: an animal, or the stand-in of a Carnivorous plant. */
function predatorOf(s: GameState, atk: Attack): Animal | undefined {
  if (atk.plant === undefined) return s.animals[atk.predator];
  const p = plantById(s, atk.plant);
  return p && plantPredator(s, p);
}

/** Anglerfish against a Carnivorous plant: it reaches for a token of the plant as a Carnivore, ignoring one bar.
 *  Empty: there is no reaching it (no token, two bars, or it could not take one). */
function anglerReach(s: GameState, ang: Animal, plant: number): (PlantBar | null)[] {
  const p = plantById(s, plant);
  const revealed = asRevealed(ang);
  const bars = p && p.food > 0 && canReceiveFood(s, revealed) ? plantBars(revealed, p) : null;
  if (!bars || bars.length > 1) return [];
  return bars.length ? [bars[0]] : [null];
}

function defenseOptions(s: GameState, atk: Attack): DefenseOption[] {
  const t = s.animals[atk.target];
  const pred = predatorOf(s, atk)!;
  const ambush = atk.via === 'ambush';
  // a trait ignored by Intellect does nothing in this attack
  const usable = (tr: TraitId) => has(t, tr) && atk.ignore !== tr;
  const opts: DefenseOption[] = [];
  let mandatory = false;
  // Anglerfish: an animal without traits is attacked — a face-down Anglerfish without traits may turn up and strike
  if (traitCount(s, t) === 0) {
    const self = isHiddenAngler(s, t);
    // (only one in the predator's location can strike it; the gambler's Anglerfish guards nobody but itself)
    const anglers = self ? [t] : s.gambler ? [] : player(s, t.owner).animals.map((id) => s.animals[id]).filter((a) => isHiddenAngler(s, a) && sameLocation(s, a, pred));
    for (const ang of anglers) {
      if (atk.plant !== undefined) {
        opts.push({ t: 'anglerPlant', angler: ang.id, ignores: anglerReach(s, ang, atk.plant) });
        continue;
      }
      const ignores = attackChoices(s, asRevealed(ang), pred, { intellect: true });
      // turning up stops the attack even when the strike itself is impossible
      opts.push({ t: 'angler', angler: ang.id, ignores: ignores.length ? ignores : [null] });
    }
    // attacked itself: it must turn up
    if (self) mandatory = true;
  }
  if (usable('running') && !atk.used.includes('running')) {
    opts.push({ t: 'running' });
    mandatory = true;
  }
  if (usable('mimicry') && !t.mimicryUsed) {
    const targets = player(s, t.owner)
      .animals.filter((id) => id !== t.id)
      .filter((id) => blockers(s, pred, s.animals[id], { ambush })?.length === 0);
    if (targets.length) {
      opts.push({ t: 'mimicry', targets });
      mandatory = true;
    }
  }
  if (usable('tailLoss'))
    opts.push({
      t: 'tailLoss',
      // a Trematode cannot be dropped by other cards; a revealed Anglerfish's Carnivore is the animal itself
      cards: [...t.traits.filter((x) => !x.innate).map((x) => x.cid), ...linksOf(s, t.id).filter((l) => l.trait !== 'trematode').map((l) => l.cid)],
    });
  if (usable('shell') && !ambush) opts.push({ t: 'shell' });
  if (usable('inkCloud') && !t.inkUsed) opts.push({ t: 'ink' });
  if (!mandatory) opts.push({ t: 'accept' });
  return opts;
}

/** With «Время летать» in the deck, an attack on an animal without traits always waits for its owner:
 *  answering at once only when there is no Anglerfish would tell everybody where the Anglerfish are. */
const anglerBluff = (s: GameState, t: Animal): boolean => flyGame(s) && traitCount(s, t) === 0;

function resolveAttack(s: GameState, atk: Attack): void {
  const victim = s.animals[atk.target];
  if (!victim || !predatorOf(s, atk)) return;
  if (has(victim, 'shy')) victim.shyAttacked = true;
  // Cnidocytes: whatever comes of the attack, the predator is paralysed once it is over (a plant has nothing to paralyse)
  if (has(victim, 'cnidocytes') && atk.ignore !== 'cnidocytes' && atk.plant === undefined) schedule(s, { k: 'paralyse', animal: atk.predator, by: victim.id });
  const opts = defenseOptions(s, atk);
  const owner = victim.owner;
  if (opts.length === 1) {
    const o = opts[0];
    if (o.t === 'accept' && !anglerBluff(s, victim)) return eat(s, atk);
    if (o.t === 'running') return applyDefense(s, atk, { t: 'defend', by: owner, choice: 'running' });
    if (o.t === 'mimicry' && o.targets.length === 1)
      return applyDefense(s, atk, { t: 'defend', by: owner, choice: 'mimicry', redirect: o.targets[0] });
    if (o.t === 'angler' && o.ignores.length === 1)
      return applyDefense(s, atk, withIgnore({ t: 'defend' as const, by: owner, choice: 'angler' as const, angler: o.angler }, o.ignores[0]));
    if (o.t === 'anglerPlant' && o.ignores.length <= 1)
      return applyDefense(s, atk, withIgnore({ t: 'defend' as const, by: owner, choice: 'anglerPlant' as const, angler: o.angler }, o.ignores[0]));
  }
  s.pending = { kind: 'defense', who: owner, attack: atk, options: opts };
}

function applyDefense(s: GameState, atk: Attack, d: Extract<Intent, { t: 'defend' }>): void {
  const target = s.animals[atk.target];
  const pred = predatorOf(s, atk)!;
  switch (d.choice) {
    case 'running': {
      const roll = rollDie(s);
      const escaped = roll >= 4;
      emit(s, { e: 'ran', animal: target.id, roll, escaped });
      if (!escaped) resolveAttack(s, { ...atk, used: [...atk.used, 'running'] });
      return;
    }
    case 'mimicry': {
      target.mimicryUsed = true;
      emit(s, { e: 'redirected', from: target.id, to: d.redirect });
      // what Intellect ignored was a trait of the first target: it does not carry over
      const next: Attack = { predator: atk.predator, target: d.redirect, used: [] };
      if (atk.via) next.via = atk.via;
      if (atk.plant !== undefined) next.plant = atk.plant;
      return resolveAttack(s, next);
    }
    case 'tailLoss': {
      const trait = dropCard(s, target, d.card);
      emit(s, { e: 'tailLost', animal: target.id, trait, card: d.card });
      if (atk.plant !== undefined) feedPlant(s, plantById(s, atk.plant)!, 1, 'tail');
      else schedule(s, { k: 'gain', animal: atk.predator, color: 'blue', fromBank: false, from: target.id });
      return;
    }
    case 'shell': {
      // hidden: not eaten, no red/blue tokens till the end of the turn; the predator gets nothing and is done
      target.shelled = true;
      pred.carnivoreUsed = true;
      emit(s, { e: 'shellHidden', animal: target.id, predator: pred.id });
      return;
    }
    case 'ink': {
      // escaped; the predator may try again in a later sub-turn of this turn
      target.inkUsed = true;
      pred.carnivoreUsed = false;
      emit(s, { e: 'ink', animal: target.id, predator: pred.id });
      return;
    }
    case 'angler': {
      const ang = s.animals[d.angler];
      ang.traits.unshift({ cid: ang.id, trait: 'carnivorous', innate: true });
      emit(s, { e: 'anglerRevealed', animal: ang.id, owner: ang.owner, predator: pred.id });
      // the attack is off: the predator stays hungry and cannot attack again this turn
      pred.carnivoreUsed = true;
      const ignore = d.ignore ?? null;
      if (!attackChoices(s, ang, pred, { intellect: true }).includes(ignore)) return;
      emit(s, { e: 'attack', predator: ang.id, target: pred.id, via: 'anglerfish' });
      if (d.ignore) emit(s, { e: 'ignored', predator: ang.id, target: pred.id, trait: d.ignore, via: 'anglerfish' });
      return resolveAttack(s, withIgnore({ predator: ang.id, target: pred.id, used: [] as Attack['used'], via: 'anglerfish' as const }, ignore));
    }
    case 'anglerPlant': {
      const ang = s.animals[d.angler];
      const p = plantById(s, atk.plant!)!;
      const ok = anglerReach(s, ang, p.id).length > 0;
      ang.traits.unshift({ cid: ang.id, trait: 'carnivorous', innate: true });
      emit(s, { e: 'anglerRevealed', animal: ang.id, owner: ang.owner, predator: pred.id });
      emit(s, { e: 'anglerPlant', animal: ang.id, plant: p.id, ok });
      // out of reach: it stands revealed, and the attack goes on
      if (!ok) return resolveAttack(s, atk);
      p.food--;
      return giveToken(s, { k: 'gain', animal: ang.id, color: 'red', fromBank: false, plant: p.id });
    }
    case 'accept':
      return eat(s, atk);
  }
}

function eat(s: GameState, atk: Attack) {
  const pred = predatorOf(s, atk)!;
  const victim = s.animals[atk.target];
  const plant = atk.plant !== undefined ? plantById(s, atk.plant)! : undefined;
  if (has(victim, 'poisonous') && atk.ignore !== 'poisonous') (plant ?? pred).poisoned = true;
  // Regeneration: the trait cards stay in the row, a new animal goes under them at the extinction
  const regen = has(victim, 'regeneration');
  const freed = regen ? leaveRemnant(s, victim) : killAnimal(s, victim);
  emit(s, { e: 'eaten', predator: pred.id, victim: victim.id, ...(regen ? { remnant: true as const } : {}), ...(plant ? { plant: plant.id } : {}) });
  for (const card of freed) emit(s, { e: 'shellFreed', card, from: victim.id });
  fungusFeeds(s);
  const scavenger: Task = { k: 'scavenger', victim: victim.id, start: seatOf(s, pred.owner), ...(victim.loc ? { loc: victim.loc } : {}) };
  if (plant) {
    feedPlant(s, plant, 2, 'meal');
    return schedule(s, scavenger);
  }
  const meal: Task = { k: 'gain', animal: pred.id, color: 'blue', fromBank: false, from: victim.id };
  schedule(s, meal, { ...meal }, scavenger);
}

function removeLink(s: GameState, linkId: number) {
  const i = s.links.findIndex((l) => l.id === linkId);
  const [l] = s.links.splice(i, 1);
  player(s, l.owner).discard.push(l.cid);
  const extra = TRAITS[l.trait].food;
  if (extra) for (const id of [l.a, l.b]) if (s.animals[id]) s.animals[id].pairNeed = (s.animals[id].pairNeed ?? 0) - extra;
}

/** Remove a dead animal with its cards. Returns the Shell cards that went to the middle of the table. */
function killAnimal(s: GameState, a: Animal): Cid[] {
  const p = player(s, a.owner);
  const freed: Cid[] = [];
  for (const l of linksOf(s, a.id)) removeLink(s, l.id);
  for (const t of a.traits) {
    if (t.innate) continue;
    // a Shell outlives its animal: it waits in the middle of the table for a new tenant
    if (t.trait === 'shell') (s.shells ??= []).push(t.cid), freed.push(t.cid);
    else p.discard.push(t.cid);
  }
  p.discard.push(a.id);
  p.animals.splice(p.animals.indexOf(a.id), 1);
  delete s.animals[a.id];
  return freed;
}

/** Regeneration: the eaten animal's card goes to the discard, its own trait cards stay as a remnant; pair cards go. */
function leaveRemnant(s: GameState, a: Animal): Cid[] {
  const p = player(s, a.owner);
  for (const l of linksOf(s, a.id)) removeLink(s, l.id);
  const traits = a.traits.filter((t) => !t.innate);
  (s.remnants ??= []).push({ id: a.id, owner: a.owner, no: a.no, traits, ...(a.loc ? { loc: a.loc } : {}) });
  p.discard.push(a.id);
  p.animals.splice(p.animals.indexOf(a.id), 1);
  delete s.animals[a.id];
  return [];
}

// ---------------------------------------------------------------------------------------------
// Extinction, dealing, scoring

function extinction(s: GameState): void {
  emit(s, { e: 'phase', phase: 'extinction' });
  s.feeding.food = 0;
  if (s.feeding.banks) s.feeding.banks = { laurasia: 0, gondwana: 0, ocean: 0 };
  // the feeding phase is over: Officinalis lets go of the traits (`dosed` keeps the animal fed through the extinction)
  if (s.plants) for (const a of Object.values(s.animals)) delete a.drugged;
  const n = s.players.length;
  const dying: { a: Animal; reason: 'hunger' | 'poison' }[] = [];
  for (let k = 0; k < n; k++)
    for (const id of s.players[(s.first + k) % n].animals) {
      const a = s.animals[id];
      if (!isFed(a)) dying.push({ a, reason: 'hunger' });
      else if (a.poisoned) dying.push({ a, reason: 'poison' });
    }
  for (const { a, reason } of dying) {
    const freed = killAnimal(s, a);
    emit(s, { e: 'died', animal: a.id, owner: a.owner, reason });
    for (const card of freed) emit(s, { e: 'shellFreed', card, from: a.id });
    fungusFeeds(s);
  }
  regenerations(s);
}

/** Regeneration at the extinction, before the deal: each remnant gets a card from its owner's hand (their choice),
 *  or the top card of the deck if the hand is empty; with neither, the traits stay where they are. */
function regenerations(s: GameState): void {
  const n = s.players.length;
  const order = (r: Remnant) => (seatOf(s, r.owner) - s.first + n) % n;
  for (const r of [...(s.remnants ?? [])].sort((x, y) => order(x) - order(y))) {
    const p = player(s, r.owner);
    if (p.hand.length > 1) {
      s.pending = { kind: 'regenerate', who: p.id, remnant: r.id, options: [...p.hand] };
      return;
    }
    if (p.hand.length === 1) rebuild(s, r.id, p.hand.pop()!, false);
    else if (s.deck.length) rebuild(s, r.id, s.deck.shift()!, true);
  }
  afterExtinction(s);
}

/** A new animal card under the remnant: the old traits, the same location, at the right end of the row. */
function rebuild(s: GameState, remnantId: Cid, cid: Cid, fromDeck: boolean) {
  const rs = s.remnants!;
  const r = rs.splice(
    rs.findIndex((x) => x.id === remnantId),
    1,
  )[0];
  const p = player(s, r.owner);
  s.animals[cid] = { ...newAnimal(cid, r.owner), no: r.no, traits: r.traits, regenerated: true, ...(r.loc ? { loc: r.loc } : {}) };
  p.animals.push(cid);
  emit(s, { e: 'regenerated', by: r.owner, animal: cid, from: r.id, ...(fromDeck ? { fromDeck: true as const } : {}) });
}

function afterExtinction(s: GameState): void {
  if (s.lastTurn) return finish(s);
  const n = s.players.length;
  const cont = continentsGame(s);
  for (const a of Object.values(s.animals)) {
    a.food = 0;
    a.blue = 0;
    a.hibernatedLastTurn = a.hibernating;
    a.hibernating = false;
    a.carnivoreUsed = a.piracyUsed = a.mimicryUsed = a.poisoned = a.grazingUsed = a.shyAttacked = a.homeoUsed = false;
    a.intellectUsed = a.inkUsed = a.shelled = a.vivUsed = a.specUsed = false;
    if (cont) a.paralysed = a.migrated = false;
    delete a.cover;
    delete a.dosed;
    delete a.atePlant;
  }
  for (const l of s.links) l.turnUsed = false;
  // step 3 of the extinction (p. 5): plants die before the cards are dealt
  if (s.plants) plantsDie(s);
  // r-strategy animals bring no cards (they breed at the start of the next turn instead), nor do regenerated ones
  const fresh = s.players.map((p) => p.animals.length === 0 && p.hand.length === 0);
  const want = s.players.map((p, i) =>
    fresh[i] ? (cont ? 10 : 6) : p.animals.filter((id) => !has(s.animals[id], 'rStrategy') && !s.animals[id].regenerated).length + 1,
  );
  for (const a of Object.values(s.animals)) if (a.regenerated) delete a.regenerated;
  // cards go round-robin from the first player (as at the table); the draw is shown player by player
  const got: Cid[][] = s.players.map(() => []);
  let pos = 0;
  let dealing = true;
  while (dealing && pos < s.deck.length) {
    dealing = false;
    for (let k = 0; k < n && pos < s.deck.length; k++) {
      const idx = (s.first + k) % n;
      if (got[idx].length < want[idx]) {
        got[idx].push(s.deck[pos++]);
        dealing = true;
      }
    }
  }
  for (let k = 0; k < n; k++) {
    const idx = (s.first + k) % n;
    if (!got[idx].length) continue;
    const taken = new Set(got[idx]);
    s.deck = s.deck.filter((c) => !taken.has(c));
    const p = s.players[idx];
    p.hand.push(...got[idx]);
    emit(s, { e: 'dealt', to: p.id, count: got[idx].length });
    // Continents: a player left with nothing puts two of the ten cards on the table as animals, one on each continent
    if (cont && fresh[idx])
      for (const loc of CONTINENTS) {
        const cid = got[idx].shift();
        if (cid === undefined) break;
        p.hand.splice(p.hand.indexOf(cid), 1);
        addAnimal(s, cid, p.id, undefined, loc);
        emit(s, { e: 'animalPlayed', by: p.id, animal: cid, via: 'newStart', loc });
      }
  }
  s.lastTurn = s.deck.length === 0;
  if (s.plants) return growthPhase(s);
  nextTurn(s);
}

function nextTurn(s: GameState): void {
  s.first = (s.first + 1) % s.players.length;
  s.turn++;
  startTurn(s);
}

/** Step 3 of the extinction: which plants live on. All at once: a group joined by Mycorrhiza lives if any of it has food,
 *  an Ephemeral and a Parasite live anyway (and save nobody), a poisoned plant dies whatever it holds; then the
 *  Parasites of the dead follow their hosts. */
function plantsDie(s: GameState): void {
  const { table, links } = s.plants!;
  const parent = new Map(table.map((p): [number, number] => [p.id, p.id]));
  const root = (id: number): number => (parent.get(id) === id ? id : root(parent.get(id)!));
  for (const l of links) parent.set(root(l.a), root(l.b));
  const fed = new Set(table.filter((p) => p.food > 0).map((p) => root(p.id)));
  const dead = new Map<number, 'food' | 'host' | 'poison'>();
  for (const p of table) {
    if (p.poisoned) dead.set(p.id, 'poison');
    else if (p.food > 0) continue;
    else if (fed.has(root(p.id)) || p.kind === 'ephemeral') p.rescued = true;
    else if (!PLANTS[p.kind].hardy) dead.set(p.id, 'food');
  }
  for (let more = true; more; ) {
    more = false;
    for (const p of table)
      if (p.host !== undefined && dead.has(p.host) && !dead.has(p.id)) {
        dead.set(p.id, 'host');
        more = true;
      }
  }
  for (const [id, reason] of dead) removePlant(s, table.find((p) => p.id === id)!, reason);
}

function removePlant(s: GameState, p: Plant, reason: 'food' | 'host' | 'poison') {
  const ps = s.plants!;
  ps.table.splice(ps.table.indexOf(p), 1);
  // the cards that lay on it are nobody's: out of the game. Its Mycorrhizas go too, the plants they joined stay.
  ps.trash.push(...p.traits.map((t) => t.cid));
  for (const l of ps.links.filter((x) => x.a === p.id || x.b === p.id)) ps.trash.push(l.cid);
  ps.links = ps.links.filter((x) => x.a !== p.id && x.b !== p.id);
  if (p.cid !== undefined) ps.trash.push(p.cid);
  else ps.discard.push(p.kind);
  emit(s, { e: 'plantDied', plant: p.id, kind: p.kind, reason });
  // a Specialization bound to it goes to its owner's discard (p. 14), from animals and from remnants alike
  const release = (traits: TraitOnAnimal[], owner: Pid, animal: Cid) => {
    for (const t of traits.filter((x) => x.plant === p.id)) {
      traits.splice(traits.indexOf(t), 1);
      player(s, owner).discard.push(t.cid);
      emit(s, { e: 'specDropped', animal, card: t.cid, trait: t.trait });
    }
  };
  for (const a of Object.values(s.animals)) release(a.traits, a.owner, a.id);
  for (const r of s.remnants ?? []) release(r.traits, r.owner, r.id);
}

/** The food a plant must have after growing, by its arrows; an empty plant does not grow (see `rescued`). */
function grown(s: GameState, p: Plant): number {
  if (p.food === 0) return 0;
  const d = PLANTS[p.kind];
  // the Liana: one token per plant that is no Liana, Parasites included (p. 8)
  if (p.kind === 'liana') return Math.min(d.max, p.food + s.plants!.table.filter((x) => x.kind !== 'liana').length);
  const row = d.growth?.filter(([from]) => from <= p.food).at(-1);
  return row ? row[1] : p.food;
}

/** The phase of growth (p. 5-8): plants grow, shelters come back, new plants appear, the rescued get their token. */
function growthPhase(s: GameState): void {
  emit(s, { e: 'phase', phase: 'growth' });
  const ps = s.plants!;
  const plan = ps.table.map((p): [Plant, number] => [p, grown(s, p)]);
  for (const [p, to] of plan) {
    if (to === p.food) continue;
    emit(s, { e: 'plantGrew', plant: p.id, from: p.food, to });
    p.food = to;
  }
  // Aedificator: a token on every plant of its location, within the Golden rule (p. 15)
  const n = s.players.length;
  for (let k = 0; k < n; k++)
    for (const id of s.players[(s.first + k) % n].animals) {
      const a = s.animals[id];
      if (!has(a, 'aedificator')) continue;
      const here = plantsAt(s, a.loc);
      if (!here.length) continue;
      emit(s, { e: 'aedificator', animal: a.id, count: here.length, ...(a.loc ? { loc: a.loc } : {}) });
      for (const p of here) feedPlant(s, p, 1, 'aedificator');
    }
  for (const p of ps.table) {
    const covers = PLANTS[p.kind].covers + p.traits.reduce((x, t) => x + PLANT_TRAITS[t.trait].covers, 0);
    if (covers === p.covers) continue;
    p.covers = covers;
    emit(s, { e: 'plantCovers', plant: p.id, covers });
    }
  // the continents: new plants start where there are fewer; with as many the First player chooses (p. 15)
  if (continentsGame(s) && newPlantsDue(s) > 0) {
    const on = (loc: Loc) => ps.table.filter((p) => p.loc === loc && p.host === undefined).length;
    const [g, l] = [on('gondwana'), on('laurasia')];
    if (g === l) {
      s.pending = { kind: 'growFirst', who: s.players[s.first].id };
      return;
    }
    return spawnNewPlants(s, g < l ? 'gondwana' : 'laurasia');
  }
  spawnNewPlants(s);
}

/** How many plants may come now: the table's number, up to its maximum (Parasites do not count), while the decks last. */
function newPlantsDue(s: GameState): number {
  const ps = s.plants!;
  const t = PLANT_TABLE[s.players.length];
  return Math.min(t.add, t.max - ps.table.filter((p) => p.host === undefined).length, ps.deck.length + ps.discard.length);
}

/** The end of the growth phase: new plants (the continents in turn, from `first`), then the rescued plants get a token. */
function spawnNewPlants(s: GameState, first?: 'laurasia' | 'gondwana'): void {
  const ps = s.plants!;
  const due = newPlantsDue(s);
  const second = first === 'laurasia' ? 'gondwana' : 'laurasia';
  for (let i = 0; i < due; i++) spawnPlant(s, first && (i % 2 ? second : first));
  for (const p of ps.table) {
    p.struck = false;
    if (!p.rescued) continue;
    delete p.rescued;
    feedPlant(s, p, 1, 'rescue');
  }
  nextTurn(s);
}

/** Trait cards that score their «+food»: all but those switched off by a Neoplasm (paralysis is temporary). */
const scoringFood = (a: Animal): number => a.traits.filter((t) => !isOff(a, t.cid)).reduce((x, t) => x + TRAITS[t.trait].food, 0);

export function scoreOf(s: GameState, pid: Pid): ScoreLine {
  const p = player(s, pid);
  let traits = 0;
  let bonus = 0;
  // one point per trait card; a pair card counts once (both animals are alive, or it would be gone)
  for (const id of p.animals) {
    const a = s.animals[id];
    traits += a.traits.length;
    bonus += scoringFood(a);
  }
  // a pair card on this player's animals: one card, plus the food it adds to both (Trematode: +1 each)
  for (const l of s.links)
    if (s.animals[l.a]?.owner === pid) {
      traits++;
      bonus += TRAITS[l.trait].food * 2;
    }
  // Regeneration with no card left to rebuild: the traits still count
  for (const r of s.remnants ?? []) if (r.owner === pid) traits += r.traits.length;
  const animals = p.animals.length;
  const line: ScoreLine = { pid, animals, traits, bonus, total: animals * 2 + traits + bonus, discard: p.discard.length };
  if (continentsGame(s)) {
    // every animal in the Ocean brings one more point
    line.ocean = p.animals.filter((id) => s.animals[id].loc === 'ocean').length;
    line.total += line.ocean;
  }
  return line;
}

function finish(s: GameState) {
  s.phase = 'gameOver';
  const scores = s.players.map((p) => scoreOf(s, p.id));
  const best = Math.max(...scores.map((x) => x.total));
  let top = scores.filter((x) => x.total === best);
  const maxDiscard = Math.max(...top.map((x) => x.discard));
  top = top.filter((x) => x.discard === maxDiscard);
  const winners = top.map((x) => x.pid);
  s.result = { scores, winners };
  emit(s, { e: 'gameOver', winners });
}

/** All cards accounted for: deck + hands + discards + table. Used by tests and the simulator. */
export function cardCount(s: GameState): number {
  let n = s.deck.length + s.links.length + (s.shells?.length ?? 0);
  for (const p of s.players) n += p.hand.length + p.discard.length;
  for (const a of Object.values(s.animals)) n += 1 + a.traits.filter((t) => !t.innate).length;
  for (const r of s.remnants ?? []) n += r.traits.length;
  if (s.plants) {
    // cards of the lizard deck among the plants; plant cards are counted apart, by `plantCardCount`
    n += s.plants.trash.length + s.plants.links.length;
    for (const p of s.plants.table) n += p.traits.length + (p.cid !== undefined ? 1 : 0);
  }
  return n;
}

/** Plant cards, wherever they are: 36 in every game. Used by tests and the simulator. */
export function plantCardCount(s: GameState): number {
  const ps = s.plants;
  return ps ? ps.deck.length + ps.discard.length + ps.table.filter((p) => p.cid === undefined).length : 0;
}

export { CARD_DEFS };
