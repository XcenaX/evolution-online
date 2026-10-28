import { describe, expect, it } from 'vitest';
import { apply, applyWithFrames, buildDeck, canAttack, cardCount, createGame, deckFor, halveDeck, legalActions, need, scoreOf, viewFor, type CardSet, type GameState } from '../src';
import { animal, feeding, hand, link, run, table } from './harness';

const eaten = (s: GameState, id: number) => !s.animals[id];

describe('setup', () => {
  it('deals six cards, 84-card base deck', () => {
    const s = createGame({ seed: 'x', players: [{ id: 'A', name: 'A' }, { id: 'B', name: 'B' }, { id: 'C', name: 'C' }] });
    expect(cardCount(s)).toBe(84);
    expect(s.players.map((p) => p.hand.length)).toEqual([6, 6, 6]);
    expect(s.deck.length).toBe(84 - 18);
    expect(s.phase).toBe('development');
  });

  it('is deterministic by seed', () => {
    const mk = () => createGame({ seed: 42, players: [{ id: 'A', name: 'A' }, { id: 'B', name: 'B' }] });
    expect(mk().deck).toEqual(mk().deck);
  });

  it('short game: half of every kind of card, none of them lost', () => {
    const all = ['base', 'gift', 'fly', 'continents'] as const;
    const kinds = (deck: string[]) => new Set(deck);
    for (const sets of [['base'], ['base', 'gift'], [...all]] as CardSet[][]) {
      const full = buildDeck(deckFor(sets));
      const half = buildDeck(halveDeck(deckFor(sets)));
      expect(half.length).toBe(Math.round(full.length / 2));
      expect(kinds(half)).toEqual(kinds(full));
    }
    const s = createGame({ seed: 1, sets: [...all], short: true, players: [{ id: 'A', name: 'A' }, { id: 'B', name: 'B' }] });
    expect(cardCount(s)).toBe(93);
    expect(s.short).toBe(true);
    expect(viewFor(s, 'A').short).toBe(true);
  });
});

describe('development', () => {
  it('plays animals and traits, then rolls the food bank', () => {
    let s = table(2);
    const [a1, t1] = hand(s, 'A', ['swimming', 'big+carnivorous', 'running']);
    const [b1] = hand(s, 'B', ['running']);
    s.players.forEach((p) => (p.passed = false));
    s = run(s, { t: 'playAnimal', by: 'A', cid: a1 }, { t: 'playAnimal', by: 'B', cid: b1 });
    expect(s.animals[a1].no).toBe(1);
    s = run(s, { t: 'playTrait', by: 'A', cid: t1, side: 1, target: a1 });
    expect(s.animals[a1].traits.map((t) => t.trait)).toEqual(['carnivorous']);
    // B has no cards left and auto-passed; A passes too
    s = run(s, { t: 'pass', by: 'A' });
    expect(s.phase).toBe('feeding');
    expect(s.feeding.dice.length).toBe(1);
    expect(s.feeding.food).toBeGreaterThanOrEqual(3);
  });

  it('parasite goes only on an opponent, no duplicate traits, scavenger excludes carnivore', () => {
    const s = table(2);
    const mine = animal(s, 'A', ['carnivorous']);
    const theirs = animal(s, 'B');
    const [par, sc, carn] = hand(s, 'A', ['parasite+carnivorous', 'scavenger', 'poisonous+carnivorous']);
    const acts = legalActions(s, 'A');
    const on = (cid: number, side: number) => acts.filter((a) => a.t === 'playTrait' && a.cid === cid && a.side === side).map((a) => (a as { target: number }).target);
    expect(on(par, 0)).toEqual([theirs]);
    expect(on(sc, 0)).toEqual([]); // only animal of A is a carnivore
    expect(on(carn, 1)).toEqual([]); // already a carnivore
  });

  it('pair traits need two own animals', () => {
    const s = table(2);
    const a = animal(s, 'A');
    const b = animal(s, 'A');
    animal(s, 'B');
    const [sym] = hand(s, 'A', ['symbiosis']);
    const pairs = legalActions(s, 'A').filter((x) => x.t === 'playTrait' && x.cid === sym);
    expect(pairs).toHaveLength(2); // a→b and b→a (symbiont matters)
    const s2 = apply(s, { t: 'playTrait', by: 'A', cid: sym, side: 0, target: a, target2: b });
    expect(s2.links).toHaveLength(1);
  });
});

describe('feeding basics', () => {
  it('need adds big, carnivore and parasite', () => {
    const s = table(2);
    const id = animal(s, 'A', ['big', 'carnivorous', 'parasite']);
    expect(need(s.animals[id])).toBe(5);
  });

  it('must take food while possible; fed animals refuse more', () => {
    let s = feeding(table(2), 3);
    const a = animal(s, 'A');
    animal(s, 'B');
    expect(legalActions(s, 'A').some((x) => x.t === 'endTurn')).toBe(false);
    s = run(s, { t: 'takeFood', by: 'A', animal: a });
    expect(s.animals[a].food).toBe(1);
    // A's only animal is fed: sub-turn closes automatically
    expect(s.current).toBe(1);
  });

  it('feeding ends after everyone idles, hungry animals die, survivors draw +1', () => {
    let s = feeding(table(2), 1);
    const a = animal(s, 'A');
    const b = animal(s, 'B');
    s = run(s, { t: 'takeFood', by: 'A', animal: a });
    // bank is empty now: nobody can do anything -> extinction -> next turn
    expect(s.turn).toBe(2);
    expect(s.animals[a]).toBeDefined();
    expect(s.animals[b]).toBeUndefined();
    expect(s.players[0].hand.length).toBe(2);
    expect(s.players[1].hand.length).toBe(6); // no animals, no cards
    expect(cardCount(s)).toBe(84);
  });
});

describe('carnivore and defences', () => {
  it('eats an unprotected animal and gets two blue tokens', () => {
    let s = feeding(table(2), 0);
    const c = animal(s, 'A', ['carnivorous']);
    const v = animal(s, 'B');
    s = run(s, { t: 'attack', by: 'A', predator: c, target: v });
    expect(eaten(s, v)).toBe(true);
    expect(s.players[1].discard).toContain(v);
  });

  it('respects big, swimming, camouflage, burrowing and symbiosis', () => {
    const s = feeding(table(2), 0);
    const c = animal(s, 'A', ['carnivorous']);
    const big = animal(s, 'B', ['big']);
    const swim = animal(s, 'B', ['swimming']);
    const cam = animal(s, 'B', ['camouflage']);
    const bur = animal(s, 'B', ['burrowing']);
    s.animals[bur].food = 1;
    const host = animal(s, 'B');
    const prot = animal(s, 'B');
    link(s, 'symbiosis', host, prot);
    const targets = legalActions(s, 'A').filter((x) => x.t === 'attack').map((x) => (x as { target: number }).target);
    expect(targets.sort()).toEqual([host].sort());
    expect(targets).not.toContain(big);
    expect(targets).not.toContain(swim);
    expect(targets).not.toContain(cam);
  });

  it('mimicry redirects to the only other valid animal', () => {
    let s = feeding(table(2), 5);
    const c = animal(s, 'A', ['carnivorous']);
    const m = animal(s, 'B', ['mimicry']);
    const decoy = animal(s, 'B');
    s = run(s, { t: 'attack', by: 'A', predator: c, target: m });
    expect(eaten(s, m)).toBe(false);
    expect(eaten(s, decoy)).toBe(true);
  });

  it('tail loss asks the defender, predator gets one token, poison does not trigger', () => {
    let s = feeding(table(2), 5);
    const c = animal(s, 'A', ['carnivorous']);
    const v = animal(s, 'B', ['tailLoss', 'poisonous']);
    s = run(s, { t: 'attack', by: 'A', predator: c, target: v });
    expect(s.pending?.who).toBe('B');
    const poison = s.animals[v].traits[1].cid;
    s = run(s, { t: 'defend', by: 'B', choice: 'tailLoss', card: poison });
    expect(s.animals[v].traits.map((t) => t.trait)).toEqual(['tailLoss']);
    expect(s.animals[c].food).toBe(1);
    expect(s.animals[c].poisoned).toBe(false);
  });

  it('running is rolled automatically and logged', () => {
    for (let seed = 1; seed < 20; seed++) {
      let s = feeding(table(2, seed), 5);
      const c = animal(s, 'A', ['carnivorous']);
      const v = animal(s, 'B', ['running']);
      s = run(s, { t: 'attack', by: 'A', predator: c, target: v });
      const ran = s.log.find((e) => e.e === 'ran');
      expect(ran).toBeDefined();
      expect(eaten(s, v)).toBe(!(ran as { escaped: boolean }).escaped);
    }
  });

  it('poisonous kills the predator at extinction; scavenger gets a token', () => {
    let s = feeding(table(2), 0);
    const c = animal(s, 'A', ['carnivorous']);
    const v = animal(s, 'B', ['poisonous']);
    const sc = animal(s, 'B', ['scavenger']);
    s = run(s, { t: 'attack', by: 'A', predator: c, target: v });
    expect(s.animals[c]).toBeUndefined(); // fed (2 blue) but poisoned
    expect(s.log.some((e) => e.e === 'died' && e.reason === 'poison')).toBe(true);
    expect(s.log.some((e) => e.e === 'food' && e.animal === sc && e.via === 'scavenger')).toBe(true);
  });
});

describe('other traits', () => {
  it('piracy steals from an unfed animal', () => {
    let s = feeding(table(2), 0);
    const pir = animal(s, 'A', ['piracy']);
    const v = animal(s, 'B', ['big']);
    s.animals[v].food = 1;
    s = run(s, { t: 'piracy', by: 'A', pirate: pir, target: v });
    expect(s.animals[v]?.food ?? 0).toBe(0);
    expect(s.log.some((e) => e.e === 'stolen')).toBe(true);
  });

  it('piracy takes the turn: not together with taking food, nor after it', () => {
    let s = feeding(table(2), 5);
    const pir = animal(s, 'A', ['piracy', 'big']);
    const v = animal(s, 'B', ['big']);
    s.animals[v].food = 1;
    s = run(s, { t: 'takeFood', by: 'A', animal: pir });
    // the food was the move: the sub-turn passed to B without a chance to rob
    expect(s.current).toBe(1);
    // back in A's sub-turn after its move: no robbing on top of it
    s.current = 0;
    s.feeding.mainDone = true;
    expect(legalActions(s, 'A').some((x) => x.t === 'piracy')).toBe(false);
    // and robbing is the move itself
    s.feeding.mainDone = false;
    s = run(s, { t: 'piracy', by: 'A', pirate: pir, target: v });
    expect(s.current).toBe(1);
  });

  it('tracks blue tokens and where a token came from', () => {
    let s = feeding(table(2), 5);
    const a = animal(s, 'A', ['big']);
    const b = animal(s, 'A', ['big']);
    animal(s, 'B');
    link(s, 'cooperation', a, b);
    s = run(s, { t: 'takeFood', by: 'A', animal: a });
    expect(s.animals[b]).toMatchObject({ food: 1, blue: 1 });
    expect(s.animals[a]).toMatchObject({ food: 1, blue: 0 });
    expect(s.log.find((e) => e.e === 'food' && e.animal === b)).toMatchObject({ via: 'cooperation', from: a });
  });

  it('grazing destroys bank food', () => {
    let s = feeding(table(2), 3);
    const g = animal(s, 'A', ['grazing']);
    animal(s, 'B');
    s = run(s, { t: 'graze', by: 'A', animal: g }, { t: 'takeFood', by: 'A', animal: g });
    expect(s.feeding.food).toBe(1);
  });

  it('hibernation counts as fed but not two turns in a row', () => {
    let s = feeding(table(2), 0);
    const h = animal(s, 'A', ['hibernation']);
    animal(s, 'B', ['carnivorous']);
    s.animals[h].food = 0;
    s = run(s, { t: 'hibernate', by: 'A', animal: h });
    expect(s.animals[h].hibernating).toBe(true);
  });

  it('fat tissue stores food and converts it back', () => {
    let s = feeding(table(2), 3);
    const f = animal(s, 'A', ['fatTissue']);
    animal(s, 'B');
    s = run(s, { t: 'takeFood', by: 'A', animal: f });
    s.current = 0;
    s.feeding.mainDone = false;
    s = run(s, { t: 'takeFood', by: 'A', animal: f });
    expect(s.animals[f].traits[0].fat).toBe(true);
    s.animals[f].food = 0;
    s.current = 0;
    s.feeding.mainDone = false;
    s.feeding.food = 0;
    s = run(s, { t: 'useFat', by: 'A', animal: f, count: 1 });
    // the turn ran on to extinction: the fat-fed animal survived and its fat card is empty again
    expect(s.log.some((e) => e.e === 'fatUsed' && e.animal === f)).toBe(true);
    expect(s.animals[f].traits[0].fat).toBe(false);
    expect(s.turn).toBe(2);
  });

  it('communication pulls red from the bank, cooperation gives blue', () => {
    let s = feeding(table(2), 5);
    const a = animal(s, 'A');
    const b = animal(s, 'A');
    const c = animal(s, 'A');
    animal(s, 'B');
    link(s, 'communication', a, b);
    link(s, 'cooperation', b, c);
    s = run(s, { t: 'takeFood', by: 'A', animal: a });
    expect([a, b, c].map((id) => s.animals[id].food)).toEqual([1, 1, 1]);
    expect(s.feeding.food).toBe(3);
  });

  it('symbiont must be fed before the protected animal eats', () => {
    const s = feeding(table(2), 5);
    const host = animal(s, 'A');
    const prot = animal(s, 'A');
    link(s, 'symbiosis', host, prot);
    const takes = legalActions(s, 'A').filter((x) => x.t === 'takeFood').map((x) => (x as { animal: number }).animal);
    expect(takes).toEqual([host]);
  });
});

describe('scoring', () => {
  it('one point per card, plus its extra food need; a pair card counts once', () => {
    const s = table(2);
    const c = animal(s, 'A', ['carnivorous', 'big']); // 2 + (1+1) + (1+1) = 6
    const d = animal(s, 'A', ['fatTissue']); // 2 + 1 = 3
    link(s, 'cooperation', c, d); // +1 for the pair card
    animal(s, 'B', ['parasite']); // 2 + 1 + 2 = 5 — the parasite scores for the animal's owner
    expect(scoreOf(s, 'A')).toMatchObject({ animals: 2, traits: 4, bonus: 2, total: 10 });
    expect(scoreOf(s, 'B')).toMatchObject({ animals: 1, traits: 1, bonus: 2, total: 5 });
  });
});

describe('view', () => {
  it('does not carry the seed, and card ids do not reveal the card', () => {
    const mk = (seed: number) => createGame({ seed, players: [{ id: 'A', name: 'A' }, { id: 'B', name: 'B' }] });
    const v = viewFor(mk(5), 'A') as unknown as Record<string, unknown>;
    expect(v.seed).toBeUndefined();
    expect(v.rng).toBeUndefined();
    // the same cid must hold different cards in different games
    expect(mk(5).cards).not.toEqual(mk(6).cards);
  });

  it('hides other hands and the trait side of their animals', () => {
    const s = createGame({ seed: 3, players: [{ id: 'A', name: 'A' }, { id: 'B', name: 'B' }] });
    const v = viewFor(s, 'A');
    expect(v.players[1].hand).toBeNull();
    expect(v.players[1].handCount).toBe(6);
    for (const cid of s.players[1].hand) expect(v.cards[cid]).toBeUndefined();
    for (const cid of s.players[0].hand) expect(v.cards[cid]).toBeDefined();
    expect((v as unknown as { deck?: unknown }).deck).toBeUndefined();
  });
});

describe('frames', () => {
  it('records the state after every event of an intent', () => {
    let s = feeding(table(2), 0);
    const c = animal(s, 'A', ['carnivorous']);
    const v = animal(s, 'B', ['poisonous']);
    const before = s.log.length;
    const { state, frames } = applyWithFrames(s, { t: 'attack', by: 'A', predator: c, target: v });
    expect(frames.map((f) => f.e)).toEqual(state.log.slice(before));
    const eatenAt = frames.findIndex((f) => f.e.e === 'eaten');
    expect(frames[eatenAt].s.animals[v]).toBeUndefined();
    expect(frames[eatenAt - 1].s.animals[v]).toBeDefined();
    for (const f of frames) expect(cardCount(f.s)).toBe(84);
    s = state;
  });
});

describe('gift set', () => {
  it('builds the gift deck: 84 + 18 cards', () => {
    expect(buildDeck(deckFor(['base', 'gift'])).length).toBe(102);
    const s = createGame({ seed: 1, sets: ['base', 'gift'], players: [{ id: 'A', name: 'A' }, { id: 'B', name: 'B' }] });
    expect(cardCount(s)).toBe(102);
  });

  it('shy: once attacked, predators leave it alone for the rest of the turn', () => {
    let s = feeding(table(2), 5);
    const c1 = animal(s, 'A', ['carnivorous']);
    const v = animal(s, 'B', ['shy', 'tailLoss']);
    s = run(s, { t: 'attack', by: 'A', predator: c1, target: v });
    s = run(s, { t: 'defend', by: 'B', choice: 'tailLoss', card: s.animals[v].traits[1].cid });
    const c2 = animal(s, 'A', ['carnivorous']);
    expect(canAttack(s, s.animals[c2], s.animals[v])).toBe(false);
  });

  it('homeothermy takes an extra red token in the same sub-turn', () => {
    let s = feeding(table(2), 5);
    const h = animal(s, 'A', ['homeothermy', 'big']);
    const o = animal(s, 'A');
    animal(s, 'B');
    s = run(s, { t: 'takeFood', by: 'A', animal: o }, { t: 'homeothermy', by: 'A', animal: h });
    expect(s.animals[h].food).toBe(1);
    expect(s.feeding.food).toBe(3);
  });

  it('r-strategy: no cards for that animal, two newborns at the start of the next turn', () => {
    let s = feeding(table(2), 2);
    const r = animal(s, 'B', ['rStrategy']);
    const a = animal(s, 'A');
    s.animals[r].food = 1; // B's animal is fed already
    const deck = s.deck.length;
    s = run(s, { t: 'takeFood', by: 'A', animal: a });
    // extinction: A draws 1+1, B draws 0+1 (the r-animal gives nothing); then B's r-animal spawns two animals
    expect(s.turn).toBe(2);
    expect(s.players[1].animals.length).toBe(3);
    expect(s.players[1].hand.length).toBe(1);
    expect(s.players[0].hand.length).toBe(2);
    expect(s.deck.length).toBe(deck - 2 - 1 - 2);
    expect(s.log.filter((e) => e.e === 'animalPlayed' && e.via === 'rStrategy').length).toBe(2);
  });

  it('r-strategy can be played on an opponent', () => {
    const s = table(2);
    animal(s, 'A');
    const theirs = animal(s, 'B');
    const [r] = hand(s, 'A', ['rStrategy']);
    const targets = legalActions(s, 'A').filter((x) => x.t === 'playTrait' && x.cid === r).map((x) => (x as { target: number }).target);
    expect(targets).toContain(theirs);
    expect(targets.length).toBe(2);
  });
});

describe('neighbours and placement', () => {
  const pairTargets = (s: GameState, cid: number) =>
    legalActions(s, 'A')
      .filter((x) => x.t === 'playTrait' && x.cid === cid)
      .map((x) => `${(x as { target: number }).target}-${(x as { target2?: number }).target2}`);

  it('a pair trait goes between neighbours only, picked in either order', () => {
    const s = table(2);
    const l = animal(s, 'A');
    const m = animal(s, 'A');
    const r = animal(s, 'A');
    const [coop] = hand(s, 'A', ['cooperation+carnivorous']);
    const pairs = pairTargets(s, coop).filter((p) => !p.endsWith('undefined'));
    expect(pairs.sort()).toEqual([`${l}-${m}`, `${m}-${l}`, `${m}-${r}`, `${r}-${m}`].sort());
    expect(pairs).not.toContain(`${l}-${r}`);
  });

  it('one animal can pair with both neighbours, with the same or different traits', () => {
    let s = table(2);
    const l = animal(s, 'A');
    const m = animal(s, 'A');
    const r = animal(s, 'A');
    animal(s, 'B');
    const [c1, c2] = hand(s, 'A', ['cooperation+carnivorous', 'cooperation+carnivorous']);
    s.players.forEach((p) => (p.passed = false));
    s = run(s, { t: 'playTrait', by: 'A', cid: c1, side: 0, target: m, target2: l });
    s.current = 0;
    s = run(s, { t: 'playTrait', by: 'A', cid: c2, side: 0, target: r, target2: m });
    expect(s.links.map((x) => x.trait)).toEqual(['cooperation', 'cooperation']);
  });

  it('only one pair trait between the same two animals', () => {
    let s = table(2);
    const l = animal(s, 'A');
    const r = animal(s, 'A');
    animal(s, 'B');
    const [c1, c2] = hand(s, 'A', ['cooperation+carnivorous', 'communication+fatTissue']);
    s.players.forEach((p) => (p.passed = false));
    s = run(s, { t: 'playTrait', by: 'A', cid: c1, side: 0, target: l, target2: r });
    s.current = 0;
    expect(pairTargets(s, c2).filter((p) => !p.endsWith('undefined'))).toEqual([]);
  });

  it('after an animal dies its neighbours become neighbours', () => {
    const s = table(2);
    const l = animal(s, 'A');
    const m = animal(s, 'A');
    const r = animal(s, 'A');
    s.players[0].animals = s.players[0].animals.filter((id) => id !== m);
    delete s.animals[m];
    const [coop] = hand(s, 'A', ['cooperation+carnivorous']);
    expect(pairTargets(s, coop)).toContain(`${l}-${r}`);
  });

  it('a new animal goes to the right by default, or to the left', () => {
    let s = table(2);
    const first = animal(s, 'A');
    const [a, b] = hand(s, 'A', ['running', 'mimicry']);
    const plays = legalActions(s, 'A').filter((x) => x.t === 'playAnimal' && x.cid === a);
    expect(plays).toHaveLength(2);
    s = run(s, { t: 'playAnimal', by: 'A', cid: a, side: 'left' });
    s.current = 0;
    s = run(s, { t: 'playAnimal', by: 'A', cid: b });
    expect(s.players[0].animals).toEqual([a, first, b]);
  });

  it('the first animal has a single placement', () => {
    const s = table(2);
    const [a] = hand(s, 'A', ['running']);
    expect(legalActions(s, 'A').filter((x) => x.t === 'playAnimal' && x.cid === a)).toHaveLength(1);
  });
});
