// Game flow: setup, the four phases, intents and their legality.
import { CARD_DEFS, TRAITS, buildDeck, deckFor, type CardSet, type PairTraitId, type TraitId } from './content';
import { nextRandom, rollDie, seedFrom, shuffle } from './rng';
import {
  asRevealed,
  attackChoices,
  blockers,
  canHunt,
  canReceiveFood,
  cardTraits,
  filledFat,
  flyGame,
  has,
  hasIntellect,
  isFed,
  isHiddenAngler,
  linksOf,
  need,
  other,
  player,
  sameLocation,
  seatOf,
  traitCount,
} from './rules';
import type { AmbushOption, Animal, Decision, Attack, Cid, DefenseOption, GameEvent, GameState, Intent, Pid, ScoreLine, Task } from './types';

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
  handSize?: number;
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

export function createGame(opts: NewGameOptions): GameState {
  const n = opts.players.length;
  if (n < 2 || n > 8) throw new Error('2–8 players');
  const seed = seedFrom(opts.seed);
  const sets = opts.sets ?? ['base'];
  const defs = [...(opts.deck ?? buildDeck(deckFor(sets)))];
  const cards: Record<Cid, string> = {};
  const s: GameState = {
    seed,
    sets,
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
  const hand = opts.handSize ?? 6;
  for (let k = 0; k < hand; k++) for (const p of s.players) if (s.deck.length) p.hand.push(s.deck.shift()!);
  s.first = Math.floor(nextRandom(s) * n);
  s.lastTurn = s.deck.length === 0;
  startTurn(s);
  return s;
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
    return d.options.flatMap((o): Intent[] => {
      if (o.t === 'running' || o.t === 'accept' || o.t === 'shell' || o.t === 'ink') return [{ t: 'defend', by: pid, choice: o.t }];
      if (o.t === 'mimicry') return o.targets.map((redirect) => ({ t: 'defend', by: pid, choice: 'mimicry', redirect }));
      if (o.t === 'angler') return o.ignores.map((ig) => withIgnore({ t: 'defend', by: pid, choice: 'angler', angler: o.angler }, ig));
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
function withIgnore<T extends object>(i: T, ig: TraitId | null | undefined): T & { ignore?: TraitId } {
  return ig ? { ...i, ignore: ig } : i;
}

function developmentActions(s: GameState, pid: Pid): Intent[] {
  const p = player(s, pid);
  const out: Intent[] = [];
  const all = Object.values(s.animals);
  const mine = p.animals.map((id) => s.animals[id]);
  for (const cid of p.hand) {
    out.push({ t: 'playAnimal', by: pid, cid });
    // pair traits go between neighbours, so where a new animal lies matters
    if (p.animals.length) out.push({ t: 'playAnimal', by: pid, cid, side: 'left' });
    cardTraits(s, cid).forEach((trait, i) => {
      const side = i as 0 | 1;
      const def = TRAITS[trait];
      if (def.animalOnly) return;
      if (def.pair) {
        // a hostile pair (Trematode) goes on two neighbours of another player
        const rows = def.hostile ? s.players.filter((x) => x.id !== pid).map((x) => x.animals.map((id) => s.animals[id])) : [mine];
        for (const row of rows)
          for (const a of row)
            for (const b of row)
              if (a.id !== b.id && canPlayTrait(s, pid, trait, a, b))
                out.push({ t: 'playTrait', by: pid, cid, side, target: a.id, target2: b.id });
      } else {
        for (const a of all) if (canPlayTrait(s, pid, trait, a)) out.push({ t: 'playTrait', by: pid, cid, side, target: a.id });
      }
    });
  }
  out.push({ t: 'pass', by: pid });
  return out;
}

/** A pair card may lie between these two: neighbours in one row, and no pair card between them yet. */
function freeGap(s: GameState, a: Animal, b?: Animal): boolean {
  if (!b || a.id === b.id || a.owner !== b.owner) return false;
  // a pair card lies between the two animals: they must be neighbours in the row
  const row = player(s, a.owner).animals;
  if (Math.abs(row.indexOf(a.id) - row.indexOf(b.id)) !== 1) return false;
  // one pair card per pair of neighbours, whatever the trait (Vlad's ruling; the printed rules forbid only the same one)
  return !s.links.some((l) => (l.a === a.id && l.b === b.id) || (l.a === b.id && l.b === a.id));
}

export function canPlayTrait(s: GameState, pid: Pid, trait: TraitId, a: Animal, b?: Animal): boolean {
  const def = TRAITS[trait];
  if (def.animalOnly) return false;
  if (def.hostile) {
    if (a.owner === pid) return false;
    if (def.pair) return freeGap(s, a, b);
    return !has(a, trait);
  }
  if (a.owner !== pid && !def.anyOwner) return false;
  if (def.pair) return a.owner === pid && freeGap(s, a, b);
  if (trait !== 'fatTissue' && has(a, trait)) return false;
  // an animal cannot have Specialization of both types
  if ((trait === 'specA' && has(a, 'specB')) || (trait === 'specB' && has(a, 'specA'))) return false;
  if (trait === 'scavenger' && has(a, 'carnivorous')) return false;
  if (trait === 'carnivorous' && has(a, 'scavenger')) return false;
  return true;
}

export function mustTakeFood(s: GameState, pid: Pid): boolean {
  if (s.feeding.mainDone || s.feeding.food <= 0) return false;
  return player(s, pid).animals.some((id) => canReceiveFood(s, s.animals[id]));
}

function feedingActions(s: GameState, pid: Pid): Intent[] {
  const p = player(s, pid);
  const out: Intent[] = [];
  const mine = p.animals.map((id) => s.animals[id]);
  const all = Object.values(s.animals);
  const f = s.feeding;
  if (!f.mainDone) {
    // piracy is a move of its own, instead of taking food or hunting (Vlad's ruling; the printed rules allow it alongside)
    for (const a of mine)
      if (has(a, 'piracy') && !a.piracyUsed && canReceiveFood(s, a))
        for (const t of all) if (t.id !== a.id && t.food > 0 && !isFed(t)) out.push({ t: 'piracy', by: pid, pirate: a.id, target: t.id });
    if (f.food > 0) for (const a of mine) if (canReceiveFood(s, a)) out.push({ t: 'takeFood', by: pid, animal: a.id });
    for (const a of mine)
      if (canHunt(a))
        for (const t of all)
          for (const ig of attackChoices(s, a, t, { intellect: hasIntellect(a) }))
            out.push(withIgnore({ t: 'attack', by: pid, predator: a.id, target: t.id }, ig));
    for (const a of mine) {
      if (!canReceiveFood(s, a)) continue;
      if (has(a, 'metamorphose')) for (const card of droppable(s, a)) out.push({ t: 'metamorphose', by: pid, animal: a.id, card });
      const spec = specOf(a);
      if (spec && !all.some((o) => o.id !== a.id && has(o, spec) && sameLocation(s, a, o))) out.push({ t: 'specialize', by: pid, animal: a.id });
    }
    for (const card of s.shells ?? []) for (const a of mine) if (canPlayTrait(s, pid, 'shell', a)) out.push({ t: 'takeShell', by: pid, card, animal: a.id });
    for (const a of mine) {
      const room = need(a) - a.food;
      if (a.hibernating || room <= 0) continue;
      for (let c = 1; c <= Math.min(filledFat(a), room); c++) out.push({ t: 'useFat', by: pid, animal: a.id, count: c });
    }
  }
  for (const a of mine) {
    if (has(a, 'grazing') && !a.grazingUsed && f.food > 0) out.push({ t: 'graze', by: pid, animal: a.id });
    if (has(a, 'homeothermy') && !a.homeoUsed && f.food > 0 && canReceiveFood(s, a)) out.push({ t: 'homeothermy', by: pid, animal: a.id });
    if (has(a, 'hibernation') && !a.hibernating && !a.hibernatedLastTurn && !s.lastTurn && !isFed(a))
      out.push({ t: 'hibernate', by: pid, animal: a.id });
  }
  return out;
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
  switch (intent.t) {
    case 'playAnimal': {
      const p = player(s, intent.by);
      p.hand.splice(p.hand.indexOf(intent.cid), 1);
      addAnimal(s, intent.cid, p.id, intent.side);
      emit(s, { e: 'animalPlayed', by: p.id, animal: intent.cid, side: intent.side });
      nextDeveloper(s, s.current + 1);
      break;
    }
    case 'playTrait': {
      const p = player(s, intent.by);
      p.hand.splice(p.hand.indexOf(intent.cid), 1);
      const trait = cardTraits(s, intent.cid)[intent.side]!;
      if (TRAITS[trait].pair) {
        s.links.push({ id: s.nextLinkId++, cid: intent.cid, trait: trait as PairTraitId, a: intent.target, b: intent.target2!, owner: p.id, used: false });
        const extra = TRAITS[trait].food;
        if (extra) for (const id of [intent.target, intent.target2!]) s.animals[id].pairNeed = (s.animals[id].pairNeed ?? 0) + extra;
      } else {
        s.animals[intent.target].traits.push({ cid: intent.cid, trait });
      }
      emit(s, { e: 'traitPlayed', by: p.id, trait, animal: intent.target, animal2: intent.target2, cid: intent.cid });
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
      for (const t of a.traits) if (left > 0 && t.trait === 'fatTissue' && t.fat) (t.fat = false), left--;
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
      schedule(s, { k: 'bank', animal: a.id, via: 'homeothermy' });
      s.feeding.acted = true;
      break;
    }
    case 'graze': {
      s.animals[intent.animal].grazingUsed = true;
      s.feeding.food--;
      emit(s, { e: 'grazed', animal: intent.animal });
      s.feeding.acted = true;
      break;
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

/** A new animal: at the right end of the row, at the left one, or at a given index (a newborn by its parent). */
function addAnimal(s: GameState, id: Cid, owner: Pid, side?: 'left' | number) {
  const p = player(s, owner);
  p.born = (p.born ?? 0) + 1;
  s.animals[id] = { ...newAnimal(id, owner), no: p.born };
  if (side === 'left') p.animals.unshift(id);
  else if (typeof side === 'number') p.animals.splice(side, 0, id);
  else p.animals.push(id);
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

/** Viviparous: once fed, the top card of the deck becomes a new fed animal next to its parent. */
function birth(s: GameState, parent: Animal) {
  if (!has(parent, 'viviparous') || parent.vivUsed || !s.deck.length) return;
  parent.vivUsed = true;
  const cid = s.deck.shift()!;
  const row = player(s, parent.owner).animals;
  const i = row.indexOf(parent.id);
  const linked = (x: Cid, y: Cid | undefined) => y !== undefined && s.links.some((l) => (l.a === x && l.b === y) || (l.a === y && l.b === x));
  // to the right of the parent; a pair card there would be torn apart, so then to its left, else at the end of the row
  const at = !linked(parent.id, row[i + 1]) ? i + 1 : !linked(parent.id, row[i - 1]) ? i : row.length;
  addAnimal(s, cid, parent.owner, at);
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

// ---------------------------------------------------------------------------------------------
// Turn structure

function startTurn(s: GameState) {
  s.phase = 'development';
  for (const p of s.players) p.passed = false;
  const n = s.players.length;
  const breeders = Array.from({ length: n }, (_, k) => s.players[(s.first + k) % n]).flatMap((p) =>
    p.animals.filter((id) => has(s.animals[id], 'rStrategy')).map(() => p),
  );
  // newborns may empty the deck: then this very turn is the last one
  if (breeders.length && s.deck.length <= breeders.length * 2) s.lastTurn = true;
  emit(s, { e: 'turnStart', turn: s.turn, first: s.players[s.first].id, last: s.lastTurn });
  // r-strategy: two top cards of the deck become new animals of the owner
  for (const p of breeders)
    for (let k = 0; k < 2 && s.deck.length; k++) {
      const cid = s.deck.shift()!;
      addAnimal(s, cid, p.id);
      emit(s, { e: 'animalPlayed', by: p.id, animal: cid, via: 'rStrategy' });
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

function startFeeding(s: GameState) {
  emit(s, { e: 'phase', phase: 'food' });
  const [dice, bonus] = FOOD_TABLE[s.players.length];
  const rolls = Array.from({ length: dice }, () => rollDie(s));
  const food = rolls.reduce((x, y) => x + y, 0) + bonus;
  s.feeding = { food, dice: rolls, mainDone: false, acted: false, idleStreak: 0 };
  emit(s, { e: 'foodRolled', dice: rolls, food });
  s.phase = 'feeding';
  emit(s, { e: 'phase', phase: 'feeding' });
  beginSubturn(s, s.first);
  autoAdvance(s);
}

function beginSubturn(s: GameState, idx: number) {
  s.current = idx % s.players.length;
  s.feeding.mainDone = false;
  s.feeding.acted = false;
  for (const l of s.links) l.used = false;
  for (const id of s.players[s.current].animals) s.animals[id].grazingUsed = s.animals[id].homeoUsed = false;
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
      // everybody else may react to an animal taking food from the bank (Ambush), clockwise from its owner
      const n = s.players.length;
      const start = seatOf(s, a.owner);
      const seats = Array.from({ length: n - 1 }, (_, k) => s.players[(start + 1 + k) % n].id);
      return schedule(s, { k: 'ambushAsk', animal: a.id, seats }, { k: 'bankGive', animal: a.id, via: t.via, from: t.from });
    }
    case 'ambushAsk':
      return askAmbush(s, t);
    case 'bankGive': {
      const a = s.animals[t.animal];
      if (!a || s.feeding.food <= 0 || !canReceiveFood(s, a)) return;
      s.feeding.food--;
      return giveToken(s, { k: 'gain', animal: a.id, color: 'red', fromBank: true, via: t.via, from: t.from });
    }
    case 'attack':
      return resolveAttack(s, t.atk);
    case 'scavenger': {
      // one scavenger in the whole game gets a blue token, starting from the predator's owner clockwise
      const n = s.players.length;
      for (let k = 0; k < n; k++) {
        const p = s.players[(t.start + k) % n];
        const sc = p.animals.map((id) => s.animals[id]).find((a) => has(a, 'scavenger') && canReceiveFood(s, a));
        if (sc) return schedule(s, { k: 'gain', animal: sc.id, color: 'blue', fromBank: false, via: 'scavenger', from: t.victim });
      }
      return;
    }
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
    a.traits.find((x) => x.trait === 'fatTissue' && !x.fat)!.fat = true;
    fat = true;
  }
  emit(s, { e: 'food', animal: a.id, color: t.color, fat, via: t.via, from: t.from });
  if (!wasFed && isFed(a)) birth(s, a);
  // pair traits react one after another, each chain to its end (in the order the pairs were played)
  schedule(s, ...linksOf(s, a.id).map((l): Task => ({ k: 'link', link: l.id, animal: a.id, color: t.color, fromBank: t.fromBank })));
}

function fireLink(s: GameState, t: Extract<Task, { k: 'link' }>) {
  const l = s.links.find((x) => x.id === t.link);
  if (!l || l.used || !s.animals[t.animal]) return;
  const o = s.animals[other(l, t.animal)];
  if (!o) return;
  if (l.trait === 'communication' && t.color === 'red' && t.fromBank) {
    if (s.feeding.food > 0 && canReceiveFood(s, o)) {
      l.used = true;
      schedule(s, { k: 'bank', animal: o.id, via: 'communication', from: t.animal });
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

function defenseOptions(s: GameState, atk: Attack): DefenseOption[] {
  const t = s.animals[atk.target];
  const pred = s.animals[atk.predator];
  const ambush = atk.via === 'ambush';
  // a trait ignored by Intellect does nothing in this attack
  const usable = (tr: TraitId) => has(t, tr) && atk.ignore !== tr;
  const opts: DefenseOption[] = [];
  let mandatory = false;
  // Anglerfish: an animal without traits is attacked — a face-down Anglerfish without traits may turn up and strike
  if (traitCount(s, t) === 0) {
    const self = isHiddenAngler(s, t);
    const anglers = self ? [t] : player(s, t.owner).animals.map((id) => s.animals[id]).filter((a) => isHiddenAngler(s, a));
    for (const ang of anglers) {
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
  if (!victim || !s.animals[atk.predator]) return;
  if (has(victim, 'shy')) victim.shyAttacked = true;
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
  }
  s.pending = { kind: 'defense', who: owner, attack: atk, options: opts };
}

function applyDefense(s: GameState, atk: Attack, d: Extract<Intent, { t: 'defend' }>): void {
  const target = s.animals[atk.target];
  const pred = s.animals[atk.predator];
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
      return resolveAttack(s, next);
    }
    case 'tailLoss': {
      const trait = dropCard(s, target, d.card);
      emit(s, { e: 'tailLost', animal: target.id, trait, card: d.card });
      schedule(s, { k: 'gain', animal: atk.predator, color: 'blue', fromBank: false, from: target.id });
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
    case 'accept':
      return eat(s, atk);
  }
}

function eat(s: GameState, atk: Attack) {
  const pred = s.animals[atk.predator];
  const victim = s.animals[atk.target];
  if (has(victim, 'poisonous') && atk.ignore !== 'poisonous') pred.poisoned = true;
  const freed = killAnimal(s, victim);
  emit(s, { e: 'eaten', predator: pred.id, victim: victim.id });
  for (const card of freed) emit(s, { e: 'shellFreed', card, from: victim.id });
  const meal: Task = { k: 'gain', animal: pred.id, color: 'blue', fromBank: false, from: victim.id };
  schedule(s, meal, { ...meal }, { k: 'scavenger', victim: victim.id, start: seatOf(s, pred.owner) });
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

// ---------------------------------------------------------------------------------------------
// Extinction, dealing, scoring

function extinction(s: GameState): void {
  emit(s, { e: 'phase', phase: 'extinction' });
  s.feeding.food = 0;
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
  }
  if (s.lastTurn) return finish(s);

  for (const a of Object.values(s.animals)) {
    a.food = 0;
    a.blue = 0;
    a.hibernatedLastTurn = a.hibernating;
    a.hibernating = false;
    a.carnivoreUsed = a.piracyUsed = a.mimicryUsed = a.poisoned = a.grazingUsed = a.shyAttacked = a.homeoUsed = false;
    a.intellectUsed = a.inkUsed = a.shelled = a.vivUsed = false;
  }
  // r-strategy animals bring no cards (they breed at the start of the next turn instead)
  const want = s.players.map((p) =>
    p.animals.length === 0 && p.hand.length === 0 ? 6 : p.animals.filter((id) => !has(s.animals[id], 'rStrategy')).length + 1,
  );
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
    s.players[idx].hand.push(...got[idx]);
    emit(s, { e: 'dealt', to: s.players[idx].id, count: got[idx].length });
  }
  s.lastTurn = s.deck.length === 0;
  s.first = (s.first + 1) % n;
  s.turn++;
  startTurn(s);
}

export function scoreOf(s: GameState, pid: Pid): ScoreLine {
  const p = player(s, pid);
  let traits = 0;
  let bonus = 0;
  // one point per trait card; a pair card counts once (both animals are alive, or it would be gone)
  for (const id of p.animals) {
    const a = s.animals[id];
    traits += a.traits.length;
    for (const t of a.traits) bonus += TRAITS[t.trait].food;
  }
  // a pair card on this player's animals: one card, plus the food it adds to both (Trematode: +1 each)
  for (const l of s.links)
    if (s.animals[l.a]?.owner === pid) {
      traits++;
      bonus += TRAITS[l.trait].food * 2;
    }
  const animals = p.animals.length;
  return { pid, animals, traits, bonus, total: animals * 2 + traits + bonus, discard: p.discard.length };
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
  return n;
}

export { CARD_DEFS };
