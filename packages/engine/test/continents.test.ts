import { describe, expect, it } from 'vitest';
import {
  CONTINENTS_FOOD,
  buildDeck,
  canAttack,
  canPlayTrait,
  cardCount,
  createGame,
  deckFor,
  has,
  legalActions,
  migrationTargets,
  need,
  scoreOf,
  viewFor,
  attackChoices,
  type GameEvent,
  type GameState,
  type Intent,
} from '../src';
import { P, animal, continents, feedingAt, hand, link, run, table } from './harness';

const acts = (s: GameState, pid: string, t: Intent['t']) => legalActions(s, pid).filter((x) => x.t === t);
const cidOf = (s: GameState, id: number, trait: string) => s.animals[id].traits.find((t) => t.trait === trait)!.cid;
const events = <K extends GameEvent['e']>(s: GameState, e: K) => s.log.filter((x): x is Extract<GameEvent, { e: K }> => x.e === e);
const traitsOf = (s: GameState, id: number) => s.animals[id].traits.map((t) => t.trait);

/** Development with empty hands except one card of `pid`: passing starts the food phase. */
function passToFood(s: GameState, pid = 'A'): GameState {
  s.phase = 'development';
  s.current = s.players.findIndex((p) => p.id === pid);
  for (const p of s.players) p.passed = false;
  hand(s, pid, ['swimming']);
  return run(s, { t: 'pass', by: pid });
}

describe('«Континенты»: deck and setup', () => {
  it('42 cards; 10 cards to each player at the start', () => {
    expect(buildDeck(deckFor(['continents'])).length).toBe(42);
    const s = createGame({ seed: 1, sets: ['base', 'continents'], players: P.slice(0, 3).map((id) => ({ id, name: id })) });
    expect(s.players.map((p) => p.hand.length)).toEqual([10, 10, 10]);
    expect(cardCount(s)).toBe(84 + 42);
    const all = createGame({ seed: 2, sets: ['base', 'gift', 'fly', 'continents'], players: P.map((id) => ({ id, name: id })) });
    expect(cardCount(all)).toBe(84 + 18 + 42 + 42);
  });

  it('a new animal goes to Laurasia or Gondwana, left or right in that row', () => {
    let s = continents(table(2));
    const old = animal(s, 'A', [], 'gondwana');
    const [c] = hand(s, 'A', ['swimming']);
    const plays = acts(s, 'A', 'playAnimal');
    expect(plays).toEqual([
      { t: 'playAnimal', by: 'A', cid: c, loc: 'laurasia' },
      { t: 'playAnimal', by: 'A', cid: c, loc: 'gondwana' },
      { t: 'playAnimal', by: 'A', cid: c, side: 'left', loc: 'gondwana' },
    ]);
    s = run(s, { t: 'playAnimal', by: 'A', cid: c, side: 'left', loc: 'gondwana' });
    expect(s.animals[c].loc).toBe('gondwana');
    expect(s.players[0].animals).toEqual([c, old]);
    expect(events(s, 'animalPlayed')[0]).toMatchObject({ animal: c, loc: 'gondwana', side: 'left' });
  });
});

describe('Food banks per location', () => {
  it('the table: Laurasia — coloured dice, Gondwana — white ones, the Ocean — fixed', () => {
    expect(CONTINENTS_FOOD[2]).toEqual({ laurasia: [1, 0], gondwana: [1, 2], ocean: 3 });
    expect(CONTINENTS_FOOD[4]).toEqual({ laurasia: [1, 2], gondwana: [2, 0], ocean: 5 });
    expect(CONTINENTS_FOOD[6]).toEqual({ laurasia: [1, 5], gondwana: [2, 3], ocean: 7 });
    expect(CONTINENTS_FOOD[8]).toEqual({ laurasia: [2, 2], gondwana: [3, 4], ocean: 9 });
    for (const n of [2, 3, 5, 7, 8]) {
      let s = createGame({ seed: n, sets: ['base', 'continents'], players: P.slice(0, n).map((id) => ({ id, name: id })) });
      while (!events(s, 'foodRolled').length) s = run(s, { t: 'pass', by: s.players[s.current].id });
      const e = events(s, 'foodRolled')[0];
      const t = CONTINENTS_FOOD[n];
      const sum = (xs: number[]) => xs.reduce((x, y) => x + y, 0);
      expect(e.diceAt!.laurasia).toHaveLength(t.laurasia[0]);
      expect(e.diceAt!.gondwana).toHaveLength(t.gondwana[0]);
      expect(e.banks).toEqual({ laurasia: sum(e.diceAt!.laurasia) + t.laurasia[1], gondwana: sum(e.diceAt!.gondwana) + t.gondwana[1], ocean: t.ocean });
      expect(e.food).toBe(e.banks!.laurasia + e.banks!.gondwana + e.banks!.ocean);
      expect(e.dice).toEqual([...e.diceAt!.laurasia, ...e.diceAt!.gondwana]);
    }
  });

  it('an animal eats only from the bank of its own location', () => {
    let s = continents(feedingAt(table(2), { gondwana: 2 }));
    const l = animal(s, 'A', [], 'laurasia');
    const g = animal(s, 'A', [], 'gondwana');
    animal(s, 'B', [], 'gondwana');
    expect(acts(s, 'A', 'takeFood')).toEqual([{ t: 'takeFood', by: 'A', animal: g }]);
    s = run(s, { t: 'takeFood', by: 'A', animal: g });
    expect(s.feeding.banks).toEqual({ laurasia: 0, gondwana: 1, ocean: 0 });
    expect(s.feeding.food).toBe(1);
    expect(s.animals[l].food).toBe(0);
  });
});

describe('One location per sub-turn', () => {
  it('the first action fixes the location: no food, traits or hunting elsewhere in that sub-turn', () => {
    let s = continents(feedingAt(table(2), { laurasia: 3, gondwana: 3 }));
    const l = animal(s, 'A', ['grazing'], 'laurasia');
    const g = animal(s, 'A', ['grazing', 'carnivorous'], 'gondwana');
    const prey = animal(s, 'B', [], 'gondwana');
    const far = animal(s, 'B', [], 'laurasia');
    // a predator never reaches another location
    expect(canAttack(s, s.animals[g], s.animals[far])).toBe(false);
    expect(acts(s, 'A', 'attack')).toEqual([{ t: 'attack', by: 'A', predator: g, target: prey }]);
    expect(acts(s, 'A', 'graze').length).toBe(2);
    s = run(s, { t: 'graze', by: 'A', animal: l });
    expect(s.feeding.loc).toBe('laurasia');
    expect(s.feeding.banks!.laurasia).toBe(2);
    // Gondwana is closed for A now: no food there, no Grazing there, no hunt from there
    expect(acts(s, 'A', 'takeFood')).toEqual([{ t: 'takeFood', by: 'A', animal: l }]);
    expect(acts(s, 'A', 'graze')).toEqual([]);
    expect(acts(s, 'A', 'attack')).toEqual([]);
  });

  it('mandatory feeding counts only the chosen location', () => {
    let s = continents(feedingAt(table(2), { laurasia: 3 }));
    const x = animal(s, 'A', [], 'laurasia');
    const h = animal(s, 'A', ['hibernation'], 'gondwana');
    // something left to do in Gondwana afterwards: converting fat
    const fat = animal(s, 'A', ['fatTissue'], 'gondwana');
    s.animals[fat].traits[0].fat = true;
    animal(s, 'B', [], 'gondwana');
    // food in Laurasia and a hungry animal there: A must eat (or make another move)
    expect(acts(s, 'A', 'endTurn')).toEqual([]);
    // Hibernation is used in Gondwana: the sub-turn is played there, and Gondwana has no food
    s = run(s, { t: 'hibernate', by: 'A', animal: h });
    expect(s.feeding.loc).toBe('gondwana');
    expect(acts(s, 'A', 'takeFood')).toEqual([]);
    expect(acts(s, 'A', 'endTurn')).toEqual([{ t: 'endTurn', by: 'A' }]);
    expect(s.animals[x].food).toBe(0);
  });

  it('Scavenger: only one in the location of the eaten animal', () => {
    let s = continents(feedingAt(table(3), {}));
    const pred = animal(s, 'A', ['carnivorous'], 'laurasia');
    const scA = animal(s, 'A', ['scavenger'], 'gondwana');
    const v = animal(s, 'B', [], 'laurasia');
    const scC = animal(s, 'C', ['scavenger'], 'laurasia');
    s = run(s, { t: 'attack', by: 'A', predator: pred, target: v });
    const fed = events(s, 'food').filter((e) => e.via === 'scavenger');
    expect(fed).toEqual([{ e: 'food', animal: scC, color: 'blue', fat: false, via: 'scavenger', from: v }]);
    expect(fed.some((e) => e.animal === scA)).toBe(false);
  });
});

describe('The Ocean', () => {
  it('playing Swimming moves the animal to the Ocean; the card goes to the discard, its pairs too', () => {
    let s = continents(table(2));
    const a = animal(s, 'A', ['running'], 'laurasia');
    const b = animal(s, 'A', [], 'laurasia');
    link(s, 'cooperation', a, b);
    const pair = s.links[0].cid;
    const [sw] = hand(s, 'A', ['swimming']);
    expect(acts(s, 'A', 'playTrait').filter((x) => x.t === 'playTrait' && x.cid === sw).map((x) => (x as { target: number }).target)).toEqual([a, b]);
    s = run(s, { t: 'playTrait', by: 'A', cid: sw, side: 0, target: a });
    expect(s.animals[a].loc).toBe('ocean');
    expect(traitsOf(s, a)).toEqual(['running']);
    expect(s.players[0].discard).toEqual([sw, pair]);
    expect(s.links).toEqual([]);
    expect(events(s, 'moved')[0]).toEqual({ e: 'moved', animal: a, from: 'laurasia', to: 'ocean', via: 'swimming', card: sw, swim: 'dropped' });
    expect(events(s, 'pairDropped')[0]).toMatchObject({ card: pair, trait: 'cooperation' });
    // already in the Ocean: Swimming cannot be played on it
    expect(canPlayTrait(s, 'A', 'swimming', s.animals[a])).toBe(false);
    expect(cardCount(s)).toBe(84);
  });

  it('every Ocean animal swims: Ocean predators hunt only there; +1 point for each Ocean animal', () => {
    const s = continents(feedingAt(table(2), { ocean: 3 }));
    const op = animal(s, 'A', ['carnivorous'], 'ocean');
    const ov = animal(s, 'B', [], 'ocean');
    const lv = animal(s, 'B', [], 'laurasia');
    const lsw = animal(s, 'B', ['swimming'], 'laurasia');
    const lp = animal(s, 'A', ['carnivorous', 'swimming'], 'laurasia');
    const land = animal(s, 'A', ['carnivorous'], 'laurasia');
    expect(canAttack(s, s.animals[op], s.animals[ov])).toBe(true);
    expect(canAttack(s, s.animals[op], s.animals[lv])).toBe(false);
    expect(canAttack(s, s.animals[op], s.animals[lsw])).toBe(false);
    expect(canAttack(s, s.animals[lp], s.animals[ov])).toBe(false);
    expect(canAttack(s, s.animals[lp], s.animals[lsw])).toBe(true);
    expect(canAttack(s, s.animals[land], s.animals[lsw])).toBe(false);
    expect(canAttack(s, s.animals[lp], s.animals[lv])).toBe(false);
    expect(scoreOf(s, 'B')).toMatchObject({ animals: 3, traits: 1, ocean: 1, total: 3 * 2 + 1 + 1 });
  });

  it('⚖️ a swimming predator with Migration hunts anybody of its location (house rule)', () => {
    const s = continents(feedingAt(table(2), { gondwana: 3 }));
    const mp = animal(s, 'A', ['carnivorous', 'migration', 'swimming'], 'gondwana');
    const sp = animal(s, 'A', ['carnivorous', 'swimming'], 'gondwana');
    const lv = animal(s, 'B', [], 'gondwana');
    const sw = animal(s, 'B', ['swimming'], 'gondwana');
    const big = animal(s, 'B', ['big'], 'gondwana');
    const far = animal(s, 'B', [], 'laurasia');
    expect(canAttack(s, s.animals[mp], s.animals[lv])).toBe(true);
    expect(canAttack(s, s.animals[mp], s.animals[sw])).toBe(true);
    // the other defences still hold, and so do the locations
    expect(canAttack(s, s.animals[mp], s.animals[big])).toBe(false);
    expect(canAttack(s, s.animals[mp], s.animals[far])).toBe(false);
    // without Migration a swimmer still hunts only swimmers
    expect(canAttack(s, s.animals[sp], s.animals[lv])).toBe(false);
  });
});

describe('Extinction and the deal', () => {
  it('a player left with no cards and no animals draws 10, two of them become animals — one on each continent', () => {
    let s = continents(feedingAt(table(2), {}));
    const a = animal(s, 'A', [], 'laurasia');
    s.animals[a].food = 1;
    s = run(s, { t: 'endTurn', by: 'A' });
    expect(s.turn).toBe(2);
    const b = s.players[1];
    expect(b.hand.length).toBe(8);
    expect(b.animals.map((id) => s.animals[id].loc)).toEqual(['laurasia', 'gondwana']);
    expect(events(s, 'animalPlayed').filter((e) => e.via === 'newStart').map((e) => e.loc)).toEqual(['laurasia', 'gondwana']);
    expect(s.players[0].hand.length).toBe(2);
    expect(cardCount(s)).toBe(84);
  });
});

describe('Herding', () => {
  it('safe while herders in the location are at least as many as predators there (everybody counts)', () => {
    const s = continents(feedingAt(table(3), {}));
    const p1 = animal(s, 'A', ['carnivorous'], 'laurasia');
    const h = animal(s, 'B', ['herding'], 'laurasia');
    expect(canAttack(s, s.animals[p1], s.animals[h])).toBe(false);
    animal(s, 'C', ['carnivorous'], 'laurasia');
    expect(canAttack(s, s.animals[p1], s.animals[h])).toBe(true);
    // a herd in another location does not help, a predator there does not count
    animal(s, 'B', ['herding'], 'gondwana');
    animal(s, 'C', ['carnivorous'], 'gondwana');
    expect(canAttack(s, s.animals[p1], s.animals[h])).toBe(true);
    // the attacker's own herding animal counts too
    animal(s, 'A', ['herding'], 'laurasia');
    expect(canAttack(s, s.animals[p1], s.animals[h])).toBe(false);
    // Intellect may ignore it
    expect(attackChoices(s, s.animals[p1], s.animals[h], { intellect: true })).toEqual(['herding']);
  });
});

describe('Neoplasm', () => {
  it('goes under the traits of another player’s animal; each food phase switches off the next trait; then death', () => {
    let s = continents(table(2));
    animal(s, 'A', [], 'laurasia');
    const v = animal(s, 'B', ['carnivorous', 'running'], 'laurasia');
    const keep = animal(s, 'B', [], 'gondwana');
    const [neo] = hand(s, 'A', ['neoplasm+swimming']);
    const targets = acts(s, 'A', 'playTrait').filter((x) => x.t === 'playTrait' && x.cid === neo && x.side === 0).map((x) => (x as { target: number }).target);
    expect(targets.sort()).toEqual([v, keep].sort());
    s = run(s, { t: 'playTrait', by: 'A', cid: neo, side: 0, target: v });
    // nobody has cards left: the food phase starts and the Neoplasm moves up over Carnivore
    expect(events(s, 'neoplasm')).toEqual([{ e: 'neoplasm', animal: v, trait: 'carnivorous', card: cidOf(s, v, 'carnivorous') }]);
    expect(traitsOf(s, v)).toEqual(['carnivorous', 'neoplasm', 'running']);
    expect(has(s.animals[v], 'carnivorous')).toBe(false);
    expect(has(s.animals[v], 'running')).toBe(true);
    expect(need(s.animals[v])).toBe(1);
    // even switched off, a second Carnivore cannot be played on it
    expect(canPlayTrait(s, 'B', 'carnivorous', s.animals[v])).toBe(false);
    // next food phase: Running goes off, nothing is left above — the animal dies
    s.animals[v].food = 1;
    s.animals[keep].food = 1;
    s = passToFood(s, 'A');
    expect(events(s, 'died')).toContainEqual({ e: 'died', animal: v, owner: 'B', reason: 'neoplasm' });
    expect(s.animals[v]).toBeUndefined();
  });

  it('on an animal with one trait it kills at the first food phase', () => {
    let s = continents(table(2));
    animal(s, 'A', [], 'laurasia');
    const v = animal(s, 'B', ['running'], 'laurasia');
    animal(s, 'B', [], 'gondwana');
    const [neo] = hand(s, 'A', ['neoplasm+swimming']);
    s = run(s, { t: 'playTrait', by: 'A', cid: neo, side: 0, target: v });
    expect(s.animals[v]).toBeUndefined();
    expect(events(s, 'died')[0]).toMatchObject({ animal: v, reason: 'neoplasm' });
  });
});

describe('Regeneration', () => {
  it('play limits: one more trait at most, and none that adds food need', () => {
    const s = continents(table(2));
    const bare = animal(s, 'A', [], 'laurasia');
    const one = animal(s, 'A', ['running'], 'laurasia');
    const carn = animal(s, 'A', ['carnivorous'], 'laurasia');
    const two = animal(s, 'A', ['running', 'camouflage'], 'laurasia');
    expect([bare, one, carn, two].map((id) => canPlayTrait(s, 'A', 'regeneration', s.animals[id]))).toEqual([true, true, false, false]);
    const r = animal(s, 'A', ['regeneration'], 'gondwana');
    expect(canPlayTrait(s, 'A', 'carnivorous', s.animals[r])).toBe(false);
    expect(canPlayTrait(s, 'A', 'running', s.animals[r])).toBe(true);
    expect(canPlayTrait(s, 'B', 'parasite', s.animals[r])).toBe(false);
    const r2 = animal(s, 'A', ['regeneration', 'running'], 'gondwana');
    expect(canPlayTrait(s, 'A', 'fatTissue', s.animals[r2])).toBe(false);
    // a pair card counts as a trait
    expect(canPlayTrait(s, 'A', 'cooperation', s.animals[r], s.animals[r2])).toBe(false);
  });

  it('eaten: the traits stay; at the extinction the owner puts a hand card under them and draws nothing for it', () => {
    let s = continents(feedingAt(table(2), {}));
    const pred = animal(s, 'A', ['carnivorous'], 'laurasia');
    const r = animal(s, 'B', ['regeneration', 'fatTissue'], 'laurasia');
    const keep = animal(s, 'B', [], 'gondwana');
    s.animals[keep].food = 1;
    const cards = hand(s, 'B', ['swimming', 'running']);
    const traitCards = s.animals[r].traits.map((t) => t.cid);
    s = run(s, { t: 'attack', by: 'A', predator: pred, target: r });
    expect(s.animals[r]).toBeUndefined();
    expect(events(s, 'eaten')[0]).toMatchObject({ victim: r, remnant: true });
    expect(s.remnants).toEqual([{ id: r, owner: 'B', no: undefined, loc: 'laurasia', traits: s.remnants![0].traits }]);
    expect(s.remnants![0].traits.map((t) => t.cid)).toEqual(traitCards);
    expect(s.animals[pred].food).toBe(2);
    expect(cardCount(s)).toBe(84);
    // nobody had anything left to do: extinction, B chooses the card
    expect(s.pending).toEqual({ kind: 'regenerate', who: 'B', remnant: r, options: cards });
    const theirs = viewFor(s, 'A').pending;
    expect(theirs?.kind === 'regenerate' && theirs.options).toEqual([]);
    s = run(s, { t: 'regenerate', by: 'B', cid: cards[1] });
    expect(s.remnants).toEqual([]);
    expect(s.animals[cards[1]]).toMatchObject({ owner: 'B', loc: 'laurasia' });
    expect(s.animals[cards[1]].traits.map((t) => t.cid)).toEqual(traitCards);
    expect(events(s, 'regenerated')[0]).toEqual({ e: 'regenerated', by: 'B', animal: cards[1], from: r });
    // the deal: 1 + the surviving animal; the regenerated one brings nothing
    expect(events(s, 'dealt').find((e) => e.to === 'B')?.count).toBe(2);
    expect(s.players[1].hand.length).toBe(1 + 2);
    expect(s.turn).toBe(2);
    expect(cardCount(s)).toBe(84);
  });

  it('with an empty hand the top card of the deck becomes the animal', () => {
    let s = continents(feedingAt(table(2), {}));
    const pred = animal(s, 'A', ['carnivorous'], 'gondwana');
    const r = animal(s, 'B', ['regeneration'], 'gondwana');
    const top = s.deck[0];
    s = run(s, { t: 'attack', by: 'A', predator: pred, target: r });
    expect(s.animals[top]).toMatchObject({ owner: 'B', loc: 'gondwana' });
    expect(traitsOf(s, top)).toEqual(['regeneration']);
    expect(events(s, 'regenerated')[0]).toEqual({ e: 'regenerated', by: 'B', animal: top, from: r, fromDeck: true });
    expect(cardCount(s)).toBe(84);
  });
});

describe('Cnidocytes', () => {
  it('the attacker is paralysed: its traits stop working, need 1 — even when the attack fails', () => {
    // (B has food to take afterwards, so the turn does not end and the paralysis is still on)
    let s = continents(feedingAt(table(2), { laurasia: 2 }));
    const pred = animal(s, 'A', ['carnivorous', 'big'], 'laurasia');
    const v = animal(s, 'B', ['cnidocytes'], 'laurasia');
    animal(s, 'B', [], 'laurasia');
    expect(need(s.animals[pred])).toBe(3);
    s = run(s, { t: 'attack', by: 'A', predator: pred, target: v });
    expect(s.animals[v]).toBeUndefined();
    expect(s.animals[pred]).toMatchObject({ paralysed: true, food: 2 });
    expect(need(s.animals[pred])).toBe(1);
    expect(has(s.animals[pred], 'carnivorous')).toBe(false);
    const order = s.log.map((e) => e.e);
    expect(order.indexOf('paralysed')).toBeGreaterThan(order.indexOf('eaten'));

    let s2 = continents(feedingAt(table(2), { laurasia: 2 }));
    const p2 = animal(s2, 'A', ['carnivorous'], 'laurasia');
    const v2 = animal(s2, 'B', ['cnidocytes', 'inkCloud'], 'laurasia');
    animal(s2, 'A', [], 'laurasia');
    s2 = run(s2, { t: 'attack', by: 'A', predator: p2, target: v2 }, { t: 'defend', by: 'B', choice: 'ink' });
    expect(s2.animals[v2]).toBeDefined();
    expect(s2.animals[p2].paralysed).toBe(true);
    expect(events(s2, 'paralysed')).toEqual([{ e: 'paralysed', animal: p2, by: v2 }]);
  });
});

describe('Recombination', () => {
  it('once per turn the pair swaps one unpaired trait each', () => {
    let s = continents(feedingAt(table(2), { laurasia: 3 }));
    const a = animal(s, 'A', ['parasite', 'running'], 'laurasia');
    const b = animal(s, 'A', ['running', 'camouflage'], 'laurasia');
    animal(s, 'A', [], 'laurasia'); // keeps A busy in the sub-turn
    animal(s, 'B', [], 'gondwana');
    link(s, 'recombination', a, b);
    const card = s.links[0].cid;
    expect(acts(s, 'A', 'recombine')).toHaveLength(4);
    const par = cidOf(s, a, 'parasite');
    const cam = cidOf(s, b, 'camouflage');
    s = run(s, { t: 'recombine', by: 'A', card, cardA: par, cardB: cam });
    expect(traitsOf(s, a)).toEqual(['running', 'camouflage']);
    expect(traitsOf(s, b)).toEqual(['running', 'parasite']);
    expect(need(s.animals[a])).toBe(1);
    expect(need(s.animals[b])).toBe(3);
    expect(events(s, 'recombined')[0]).toEqual({ e: 'recombined', card, a, b, traitA: 'parasite', traitB: 'camouflage' });
    // a free action: food is still to be taken, but no second swap this turn
    expect(acts(s, 'A', 'recombine')).toEqual([]);
    expect(acts(s, 'A', 'takeFood').length).toBeGreaterThan(0);
  });

  it('a received duplicate goes to the discard; a used once-per-turn trait stays used', () => {
    let s = continents(feedingAt(table(2), { laurasia: 3 }));
    const a = animal(s, 'A', ['running', 'piracy'], 'laurasia');
    const b = animal(s, 'A', ['camouflage', 'running'], 'laurasia');
    animal(s, 'A', [], 'laurasia');
    animal(s, 'B', [], 'gondwana');
    link(s, 'recombination', a, b);
    s.animals[a].piracyUsed = true;
    const bRun = cidOf(s, b, 'running');
    s = run(s, { t: 'recombine', by: 'A', card: s.links[0].cid, cardA: cidOf(s, a, 'piracy'), cardB: bRun });
    expect(traitsOf(s, a)).toEqual(['running']);
    expect(s.players[0].discard).toEqual([bRun]);
    expect(events(s, 'recombined')[0].dropped).toEqual([{ animal: a, trait: 'running', card: bRun }]);
    expect(traitsOf(s, b)).toEqual(['camouflage', 'piracy']);
    expect(s.animals[b].piracyUsed).toBe(true);
  });
});

describe('Aedificator', () => {
  it('two more red tokens in its location at the start of feeding', () => {
    let s = continents(table(2));
    const ae = animal(s, 'A', ['aedificator'], 'gondwana');
    animal(s, 'B', [], 'gondwana');
    s = passToFood(s, 'A');
    const rolled = events(s, 'foodRolled')[0];
    expect(events(s, 'aedificator')).toEqual([{ e: 'aedificator', animal: ae, loc: 'gondwana', count: 2 }]);
    expect(s.feeding.banks!.gondwana).toBe(rolled.banks!.gondwana + 2);
    expect(s.feeding.food).toBe(rolled.food + 2);
  });
});

describe('Migration', () => {
  it('declared for the whole sub-turn: several animals move, no food, no other traits', () => {
    let s = continents(feedingAt(table(2), { laurasia: 3, gondwana: 3 }));
    const m1 = animal(s, 'A', ['migration'], 'laurasia');
    const m2 = animal(s, 'A', ['migration', 'grazing'], 'gondwana');
    animal(s, 'B', [], 'gondwana');
    expect(acts(s, 'A', 'migrate')).toEqual([
      { t: 'migrate', by: 'A', animal: m1, to: 'gondwana' },
      { t: 'migrate', by: 'A', animal: m2, to: 'laurasia' },
    ]);
    s = run(s, { t: 'migrate', by: 'A', animal: m1, to: 'gondwana' });
    expect(s.animals[m1].loc).toBe('gondwana');
    expect(s.feeding.migrating).toBe(true);
    // only more migrations or the end of the sub-turn
    expect(legalActions(s, 'A')).toEqual([
      { t: 'migrate', by: 'A', animal: m2, to: 'laurasia' },
      { t: 'endTurn', by: 'A' },
    ]);
    s = run(s, { t: 'migrate', by: 'A', animal: m2, to: 'laurasia' });
    expect(s.animals[m2].loc).toBe('laurasia');
    expect(events(s, 'migration')).toEqual([{ e: 'migration', by: 'A' }]);
    // once per turn
    expect(migrationTargets(s, s.animals[m1])).toEqual([]);
  });

  it('not after another action of the sub-turn; a plain animal never goes to the Ocean', () => {
    let s = continents(feedingAt(table(2), { laurasia: 3 }));
    const m = animal(s, 'A', ['migration', 'grazing'], 'laurasia');
    animal(s, 'B', [], 'gondwana');
    expect(migrationTargets(s, s.animals[m])).toEqual(['gondwana']);
    s = run(s, { t: 'graze', by: 'A', animal: m });
    expect(acts(s, 'A', 'migrate')).toEqual([]);
  });

  it('a swimmer goes Ocean ↔ continent, taking the Swimming card from the discard and leaving it there', () => {
    let s = continents(feedingAt(table(2), { ocean: 2, laurasia: 2 }));
    const o = animal(s, 'A', ['migration'], 'ocean');
    animal(s, 'B', [], 'laurasia');
    // no Swimming card in the discard: it cannot leave the Ocean
    expect(migrationTargets(s, s.animals[o])).toEqual([]);
    const sw = s.deck.pop()!;
    s.cards[sw] = 'migration+swimming';
    s.players[0].discard.push(sw);
    expect(migrationTargets(s, s.animals[o])).toEqual(['laurasia', 'gondwana']);
    s = run(s, { t: 'migrate', by: 'A', animal: o, to: 'laurasia' });
    expect(s.animals[o].loc).toBe('laurasia');
    expect(s.animals[o].traits).toContainEqual({ cid: sw, trait: 'swimming' });
    expect(s.players[0].discard).not.toContain(sw);
    expect(events(s, 'moved')[0]).toMatchObject({ from: 'ocean', to: 'laurasia', via: 'migration', card: sw, swim: 'taken' });
    // next turn: ⚖️ house rule, a swimmer with Migration goes back to the Ocean or on to the other continent
    s.animals[o].migrated = false;
    s = feedingAt(s, { laurasia: 1 }, 0);
    expect(migrationTargets(s, s.animals[o])).toEqual(['ocean', 'gondwana']);
    s = run(s, { t: 'migrate', by: 'A', animal: o, to: 'ocean' });
    expect(s.animals[o].loc).toBe('ocean');
    expect(traitsOf(s, o)).toEqual(['migration']);
    expect(s.players[0].discard).toContain(sw);
  });

  it('⚖️ a swimmer with Migration crosses between the continents and keeps its Swimming card (house rule)', () => {
    let s = continents(feedingAt(table(2), { laurasia: 2, gondwana: 2 }));
    const m = animal(s, 'A', ['migration', 'swimming'], 'laurasia');
    const sw = cidOf(s, m, 'swimming');
    animal(s, 'B', [], 'gondwana');
    expect(migrationTargets(s, s.animals[m])).toEqual(['ocean', 'gondwana']);
    s = run(s, { t: 'migrate', by: 'A', animal: m, to: 'gondwana' });
    expect(s.animals[m].loc).toBe('gondwana');
    expect(s.animals[m].traits).toContainEqual({ cid: sw, trait: 'swimming' });
    expect(s.players[0].discard).not.toContain(sw);
  });

  it('Flight with 1–2 trait cards migrates between the continents like Migration', () => {
    const s = continents(feedingAt(table(2), {}));
    const f1 = animal(s, 'A', ['flight'], 'laurasia');
    const f2 = animal(s, 'A', ['flight', 'running'], 'gondwana');
    const f3 = animal(s, 'A', ['flight', 'running', 'camouflage'], 'laurasia');
    const fsw = animal(s, 'A', ['flight', 'swimming'], 'laurasia');
    expect(migrationTargets(s, s.animals[f1])).toEqual(['gondwana']);
    expect(migrationTargets(s, s.animals[f2])).toEqual(['laurasia']);
    expect(migrationTargets(s, s.animals[f3])).toEqual([]);
    // a flying swimmer may skip the Ocean
    expect(migrationTargets(s, s.animals[fsw])).toEqual(['gondwana']);
    // a pair card makes it heavier
    const n = animal(s, 'A', [], 'gondwana');
    link(s, 'cooperation', f2, n);
    expect(migrationTargets(s, s.animals[f2])).toEqual([]);
  });

  it('a pair is dropped when its animals end up in different locations', () => {
    let s = continents(feedingAt(table(2), { gondwana: 2 }));
    const m = animal(s, 'A', ['migration'], 'laurasia');
    const n = animal(s, 'A', [], 'laurasia');
    link(s, 'trematode', m, n, 'B');
    animal(s, 'B', [], 'gondwana');
    s = run(s, { t: 'migrate', by: 'A', animal: m, to: 'gondwana' });
    expect(s.links).toEqual([]);
    expect(need(s.animals[m])).toBe(1);
    expect(s.players[1].discard.length).toBe(1);
  });
});

describe('Suckerfish', () => {
  it('follows a migrant from the same location: the migrating player first, then clockwise; pairs that move together stay', () => {
    let s = continents(feedingAt(table(3), { laurasia: 2, gondwana: 2 }));
    const m = animal(s, 'A', ['migration'], 'laurasia');
    const sA = animal(s, 'A', ['suckerfish'], 'laurasia');
    link(s, 'cooperation', m, sA);
    const sB = animal(s, 'B', ['suckerfish'], 'laurasia');
    const sB2 = animal(s, 'B', ['suckerfish'], 'laurasia');
    animal(s, 'C', ['suckerfish'], 'gondwana');
    s = run(s, { t: 'migrate', by: 'A', animal: m, to: 'gondwana' });
    expect(s.pending).toEqual({ kind: 'follow', who: 'A', migrant: m, from: 'laurasia', to: 'gondwana', options: [sA] });
    s = run(s, { t: 'follow', by: 'A', animal: sA });
    expect(s.pending).toMatchObject({ kind: 'follow', who: 'B', options: [sB, sB2] });
    s = run(s, { t: 'follow', by: 'B', animal: sB });
    expect(s.pending).toMatchObject({ kind: 'follow', who: 'B', options: [sB2] });
    s = run(s, { t: 'follow', by: 'B', animal: null });
    // C's Suckerfish is already in Gondwana: nobody asks it
    expect(s.pending).toBeNull();
    expect([m, sA, sB, sB2].map((id) => s.animals[id].loc)).toEqual(['gondwana', 'gondwana', 'gondwana', 'laurasia']);
    expect(events(s, 'moved').map((e) => e.via)).toEqual(['migration', 'suckerfish', 'suckerfish']);
    expect(s.links).toHaveLength(1);
    expect(acts(s, 'A', 'takeFood')).toEqual([]);
  });
});

describe('Expansions together', () => {
  it('Viviparous and r-Strategy: newborns in the parent’s location', () => {
    let s = continents(feedingAt(table(2), { gondwana: 1 }), 'gift', 'fly');
    const v = animal(s, 'A', ['viviparous'], 'gondwana');
    animal(s, 'B', [], 'laurasia');
    s.animals[v].food = 1; // Viviparous needs 2: one more token feeds it
    s = run(s, { t: 'takeFood', by: 'A', animal: v });
    const baby = events(s, 'born')[0].animal;
    expect(s.animals[baby].loc).toBe('gondwana');

    let s2 = continents(feedingAt(table(2), {}), 'gift');
    const r = animal(s2, 'A', ['rStrategy'], 'gondwana');
    s2.animals[r].food = 1;
    const k = animal(s2, 'B', [], 'laurasia');
    s2.animals[k].food = 1;
    s2 = run(s2, { t: 'endTurn', by: 'A' });
    const born = events(s2, 'animalPlayed').filter((e) => e.via === 'rStrategy');
    expect(born.map((e) => [s2.animals[e.animal].loc, e.loc])).toEqual([
      ['gondwana', 'gondwana'],
      ['gondwana', 'gondwana'],
    ]);
  });

  it('Anglerfish: keeps working in the Ocean, but strikes only a predator in its own location', () => {
    let s = continents(feedingAt(table(2), { ocean: 2 }), 'fly');
    const pred = animal(s, 'A', ['carnivorous'], 'ocean');
    const v = animal(s, 'B', [], 'ocean');
    const far = animal(s, 'B', [], 'laurasia');
    s.cards[far] = 'anglerfish';
    const near = animal(s, 'B', [], 'ocean');
    s.cards[near] = 'anglerfish';
    s = run(s, { t: 'attack', by: 'A', predator: pred, target: v });
    expect(legalActions(s, 'B')).toEqual([
      { t: 'defend', by: 'B', choice: 'angler', angler: near },
      { t: 'defend', by: 'B', choice: 'accept' },
    ]);
    s = run(s, { t: 'defend', by: 'B', choice: 'angler', angler: near });
    expect(s.animals[pred]).toBeUndefined();
  });

  it('Specialization: the types merge, but only within one location', () => {
    let s = continents(feedingAt(table(2), {}), 'fly');
    const a = animal(s, 'A', ['specA'], 'laurasia');
    const b = animal(s, 'B', ['specB'], 'laurasia');
    expect(acts(s, 'A', 'specialize')).toEqual([]);
    s.animals[b].loc = 'gondwana';
    expect(acts(s, 'A', 'specialize')).toEqual([{ t: 'specialize', by: 'A', animal: a }]);
  });
});
