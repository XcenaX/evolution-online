import { describe, expect, it } from 'vitest';
import { buildDeck, canAttack, canPlayTrait, cardCount, createGame, deckFor, legalActions, need, scoreOf, viewFor, type GameState, type Intent } from '../src';
import { angler, animal, feeding, fly, hand, link, run, table } from './harness';

const acts = (s: GameState, pid: string, t: Intent['t']) => legalActions(s, pid).filter((x) => x.t === t);
const cidOf = (s: GameState, id: number, trait: string) => s.animals[id].traits.find((t) => t.trait === trait)!.cid;

describe('«Время летать»: deck', () => {
  it('42 cards; any combination with the base set deals', () => {
    expect(buildDeck(deckFor(['fly'])).length).toBe(42);
    const s = createGame({ seed: 1, sets: ['base', 'gift', 'fly'], players: [{ id: 'A', name: 'A' }, { id: 'B', name: 'B' }] });
    expect(cardCount(s)).toBe(84 + 18 + 42);
  });

  it('the Anglerfish card is played only as an animal', () => {
    const s = table(2);
    animal(s, 'A');
    const [g] = hand(s, 'A', ['anglerfish']);
    expect(legalActions(s, 'A').filter((x) => x.t === 'playTrait' && x.cid === g)).toEqual([]);
    expect(legalActions(s, 'A').filter((x) => x.t === 'playAnimal' && x.cid === g)).toHaveLength(2);
  });
});

describe('Ambush', () => {
  it('attacks an animal taking red food from the bank; eaten — the token stays in the bank', () => {
    let s = fly(feeding(table(2), 3));
    const v = animal(s, 'A', ['grazing']);
    const w = animal(s, 'A'); // keeps A in the game
    const amb = animal(s, 'B', ['carnivorous', 'ambush']);
    s = run(s, { t: 'takeFood', by: 'A', animal: v });
    expect(s.pending).toMatchObject({ kind: 'ambush', who: 'B', target: v });
    expect(legalActions(s, 'A')).toEqual([]);
    s = run(s, { t: 'ambush', by: 'B', predator: amb });
    expect(s.animals[v]).toBeUndefined();
    expect(s.feeding.food).toBe(3);
    expect(s.animals[amb]).toMatchObject({ food: 2, carnivoreUsed: true });
    expect(s.log.map((e) => e.e)).toContain('ambush');
    expect(s.animals[w]).toBeDefined();
  });

  it('declined — the animal eats as usual', () => {
    let s = fly(feeding(table(2), 3));
    const v = animal(s, 'A', ['grazing']);
    animal(s, 'B', ['carnivorous', 'ambush']);
    s = run(s, { t: 'takeFood', by: 'A', animal: v }, { t: 'ambush', by: 'B', predator: null });
    expect(s.animals[v].food).toBe(1);
    expect(s.feeding.food).toBe(2);
  });

  it('Burrowing does not help against it', () => {
    let s = fly(feeding(table(2), 3));
    const v = animal(s, 'A', ['burrowing', 'fatTissue']);
    s.animals[v].food = 1; // fed: safe in its burrow from ordinary hunts
    const amb = animal(s, 'B', ['carnivorous', 'ambush']);
    expect(canAttack(s, s.animals[amb], s.animals[v])).toBe(false);
    s = run(s, { t: 'takeFood', by: 'A', animal: v }, { t: 'ambush', by: 'B', predator: amb });
    expect(s.animals[v]).toBeUndefined();
  });

  it('chains: Communication pulls a token from the bank — another window for the partner', () => {
    let s = fly(feeding(table(2), 5));
    const a = animal(s, 'A', ['fatTissue']);
    const b = animal(s, 'A', ['fatTissue']);
    link(s, 'communication', a, b);
    const amb = animal(s, 'B', ['carnivorous', 'ambush']);
    s = run(s, { t: 'takeFood', by: 'A', animal: a });
    expect(s.pending).toMatchObject({ kind: 'ambush', target: a });
    s = run(s, { t: 'ambush', by: 'B', predator: null });
    expect(s.animals[a].food).toBe(1);
    expect(s.pending).toMatchObject({ kind: 'ambush', target: b });
    s = run(s, { t: 'ambush', by: 'B', predator: amb });
    expect(s.animals[b]).toBeUndefined();
    expect(s.feeding.food).toBe(4);
  });
});

describe('Flight', () => {
  it('a predator with as many traits or more cannot attack it', () => {
    const s = feeding(table(2), 0);
    const light = animal(s, 'A', ['carnivorous']); // 1 trait
    const heavy = animal(s, 'A', ['carnivorous', 'big']); // 2 traits
    const bird = animal(s, 'B', ['flight', 'running']); // 2 traits
    expect(canAttack(s, s.animals[light], s.animals[bird])).toBe(true);
    expect(canAttack(s, s.animals[heavy], s.animals[bird])).toBe(false);
    // pair cards and parasites make it heavier
    const nest = animal(s, 'B');
    link(s, 'cooperation', bird, nest);
    expect(canAttack(s, s.animals[heavy], s.animals[bird])).toBe(true);
  });
});

describe('Intellect', () => {
  it('ignores Camouflage: the only way to attack, once per turn', () => {
    let s = feeding(table(2), 0);
    const pred = animal(s, 'A', ['carnivorous', 'intellect']);
    const cam = animal(s, 'B', ['camouflage']);
    const both = animal(s, 'B', ['camouflage', 'big']);
    const attacks = acts(s, 'A', 'attack');
    expect(attacks).toEqual([{ t: 'attack', by: 'A', predator: pred, target: cam, ignore: 'camouflage' }]);
    expect(attacks.some((x) => x.t === 'attack' && x.target === both)).toBe(false);
    s = run(s, attacks[0]);
    expect(s.animals[cam]).toBeUndefined();
    expect(s.log.some((e) => e.e === 'ignored' && e.trait === 'camouflage')).toBe(true);
  });

  it('may switch off a reactive defence: Running', () => {
    let s = feeding(table(2), 0);
    const pred = animal(s, 'A', ['carnivorous', 'intellect']);
    const v = animal(s, 'B', ['running']);
    const options = acts(s, 'A', 'attack').map((x) => (x as { ignore?: string }).ignore);
    expect(options).toEqual([undefined, 'running']);
    s = run(s, { t: 'attack', by: 'A', predator: pred, target: v, ignore: 'running' });
    expect(s.log.some((e) => e.e === 'ran')).toBe(false);
    expect(s.animals[v]).toBeUndefined();
  });

  it('a poisonous victim ignored by Intellect does not poison', () => {
    let s = feeding(table(2), 0);
    const pred = animal(s, 'A', ['carnivorous', 'intellect']);
    const v = animal(s, 'B', ['poisonous']);
    s = run(s, { t: 'attack', by: 'A', predator: pred, target: v, ignore: 'poisonous' });
    expect(s.animals[v]).toBeUndefined();
    expect(s.log.some((e) => e.e === 'died' && e.reason === 'poison')).toBe(false);
  });
});

describe('Anglerfish', () => {
  it('turns up when an animal without traits is attacked and eats the predator', () => {
    let s = fly(feeding(table(2), 2));
    const pred = animal(s, 'A', ['carnivorous']);
    const v = animal(s, 'B');
    const g = angler(s, 'B');
    s = run(s, { t: 'attack', by: 'A', predator: pred, target: v });
    expect(s.pending?.kind).toBe('defense');
    // hidden information: the attacker's view does not show which animal is an Anglerfish
    const theirs = viewFor(s, 'A');
    expect(theirs.cards[g]).toBeUndefined();
    expect(theirs.pending?.kind === 'defense' && theirs.pending.options).toEqual([{ t: 'accept' }]);
    expect(legalActions(s, 'B')).toEqual([
      { t: 'defend', by: 'B', choice: 'angler', angler: g },
      { t: 'defend', by: 'B', choice: 'accept' },
    ]);
    s = run(s, { t: 'defend', by: 'B', choice: 'angler', angler: g });
    expect(s.animals[v]).toBeDefined();
    expect(s.animals[pred]).toBeUndefined();
    expect(s.animals[g].traits).toEqual([{ cid: g, trait: 'carnivorous', innate: true }]);
    expect(s.animals[g].food).toBe(2);
    expect(viewFor(s, 'A').cards[g]).toBe('anglerfish');
    // a revealed Anglerfish is an animal with Carnivore: 2 + 1 + 1
    expect(scoreOf(s, 'B').total).toBe(2 + 4);
    expect(cardCount(s)).toBe(84);
  });

  it('attacked itself, it must turn up', () => {
    let s = fly(feeding(table(2), 0));
    const pred = animal(s, 'A', ['carnivorous']);
    const g = angler(s, 'B');
    s = run(s, { t: 'attack', by: 'A', predator: pred, target: g });
    expect(s.log.some((e) => e.e === 'anglerRevealed' && e.animal === g)).toBe(true);
    expect(s.animals[pred]).toBeUndefined();
    expect(s.animals[g]).toBeDefined();
  });

  it('a pair trait counts as a trait: on the attacked animal or on the Anglerfish', () => {
    let s = fly(feeding(table(2), 0));
    const pred = animal(s, 'A', ['carnivorous']);
    const v = animal(s, 'B');
    const w = animal(s, 'B');
    const g = angler(s, 'B');
    link(s, 'cooperation', v, w);
    expect(acts(run(s, { t: 'attack', by: 'A', predator: pred, target: v }), 'B', 'defend').some((x) => x.t === 'defend' && x.choice === 'angler')).toBe(false);
    s.links = [];
    link(s, 'cooperation', g, w);
    expect(acts(run(s, { t: 'attack', by: 'A', predator: pred, target: v }), 'B', 'defend').some((x) => x.t === 'defend' && x.choice === 'angler')).toBe(false);
  });

  it('works against an Ambush and after Mimicry turns the attack to an animal without traits', () => {
    let s = fly(feeding(table(2), 3));
    const v = animal(s, 'A');
    const g = angler(s, 'A');
    const amb = animal(s, 'B', ['carnivorous', 'ambush']);
    s = run(s, { t: 'takeFood', by: 'A', animal: v });
    s = run(s, { t: 'ambush', by: 'B', predator: amb });
    expect(acts(s, 'A', 'defend')).toContainEqual({ t: 'defend', by: 'A', choice: 'angler', angler: g });

    let m = fly(feeding(table(2), 0));
    const pred = animal(m, 'A', ['carnivorous']);
    const mim = animal(m, 'B', ['mimicry']);
    const bare = animal(m, 'B');
    const g2 = angler(m, 'B');
    m = run(m, { t: 'attack', by: 'A', predator: pred, target: mim });
    m = run(m, { t: 'defend', by: 'B', choice: 'mimicry', redirect: bare });
    expect(acts(m, 'B', 'defend')).toContainEqual({ t: 'defend', by: 'B', choice: 'angler', angler: g2 });
  });

  it('once turned up, it is a Carnivore and guards nobody; without an Anglerfish the owner is still asked (bluff)', () => {
    let s = fly(feeding(table(3), 0));
    const p1 = animal(s, 'A', ['carnivorous']);
    const p2 = animal(s, 'C', ['carnivorous']);
    const v = animal(s, 'B');
    const g = angler(s, 'B');
    s = run(s, { t: 'attack', by: 'A', predator: p1, target: v }, { t: 'defend', by: 'B', choice: 'angler', angler: g });
    s.current = 2;
    s.feeding.mainDone = false;
    s = run(s, { t: 'attack', by: 'C', predator: p2, target: v });
    expect(s.pending).toMatchObject({ kind: 'defense', who: 'B' });
    expect(acts(s, 'B', 'defend')).toEqual([{ t: 'defend', by: 'B', choice: 'accept' }]);
  });

  it('gambler mode: 12 more Anglerfish, «Время летать» always in, halved in a short game', () => {
    const players = [{ id: 'A', name: 'A' }, { id: 'B', name: 'B' }];
    const anglers = (g: GameState) => Object.values(g.cards).filter((c) => c === 'anglerfish').length;
    const s = createGame({ seed: 1, sets: ['base'], gambler: true, players });
    expect(s.sets).toEqual(['base', 'fly']);
    expect(s.gambler).toBe(true);
    expect(anglers(s)).toBe(16);
    expect(cardCount(s)).toBe(84 + 42 + 12);
    expect(anglers(createGame({ seed: 1, sets: ['base', 'fly'], gambler: true, short: true, players }))).toBe(8);
    expect(viewFor(s, 'A').gambler).toBe(true);
  });

  it('gambler mode: an Anglerfish turns up only when it is attacked itself — a guess, not a guard', () => {
    let s = fly(feeding(table(2), 0));
    s.gambler = true;
    const pred = animal(s, 'A', ['carnivorous']);
    const v = animal(s, 'B');
    const g = angler(s, 'B');
    // a plain bare animal: no Anglerfish to call, but the owner is still asked, so the pause tells nothing
    let t = run(s, { t: 'attack', by: 'A', predator: pred, target: v });
    expect(t.pending).toMatchObject({ kind: 'defense', who: 'B' });
    expect(acts(t, 'B', 'defend')).toEqual([{ t: 'defend', by: 'B', choice: 'accept' }]);
    t = run(t, { t: 'defend', by: 'B', choice: 'accept' });
    expect(t.animals[v]).toBeUndefined();
    // guessed the Anglerfish: it turns up and eats the predator
    t = run(s, { t: 'attack', by: 'A', predator: pred, target: g });
    expect(t.log.some((e) => e.e === 'anglerRevealed' && e.animal === g)).toBe(true);
    expect(t.animals[pred]).toBeUndefined();
  });

  it('does not work once the attacked animal or the Anglerfish has a trait', () => {
    let s = fly(feeding(table(2), 0));
    const pred = animal(s, 'A', ['carnivorous']);
    const v = animal(s, 'B', ['fatTissue']);
    angler(s, 'B');
    s = run(s, { t: 'attack', by: 'A', predator: pred, target: v });
    expect(s.animals[v]).toBeUndefined();
  });

  it('ignores one trait of the predator; turning up stops the attack even if it cannot strike', () => {
    let s = fly(feeding(table(2), 0));
    const pred = animal(s, 'A', ['carnivorous', 'big']);
    const v = animal(s, 'B');
    const g = angler(s, 'B');
    s = run(s, { t: 'attack', by: 'A', predator: pred, target: v });
    expect(legalActions(s, 'B')[0]).toEqual({ t: 'defend', by: 'B', choice: 'angler', angler: g, ignore: 'big' });
    s = run(s, legalActions(s, 'B')[0]);
    expect(s.animals[pred]).toBeUndefined();

    let s2 = fly(feeding(table(2), 2));
    const p2 = animal(s2, 'A', ['carnivorous', 'big', 'camouflage']);
    const v2 = animal(s2, 'B');
    const g2 = angler(s2, 'B');
    s2 = run(s2, { t: 'attack', by: 'A', predator: p2, target: v2 }, { t: 'defend', by: 'B', choice: 'angler', angler: g2 });
    expect(s2.animals[p2]).toBeDefined();
    expect(s2.animals[v2]).toBeDefined();
    expect(s2.animals[p2].carnivoreUsed).toBe(true);
  });

  it('Intellect cannot stop it', () => {
    let s = fly(feeding(table(2), 0));
    const pred = animal(s, 'A', ['carnivorous', 'intellect']);
    const v = animal(s, 'B');
    const g = angler(s, 'B');
    expect(acts(s, 'A', 'attack').filter((x) => x.t === 'attack' && x.target === v)).toEqual([{ t: 'attack', by: 'A', predator: pred, target: v }]);
    s = run(s, { t: 'attack', by: 'A', predator: pred, target: v }, { t: 'defend', by: 'B', choice: 'angler', angler: g });
    expect(s.animals[pred]).toBeUndefined();
  });
});

describe('Shell', () => {
  it('hides: not eaten, no food this turn; after death the shell waits in the middle and moves later', () => {
    let s = feeding(table(2), 0);
    const pred = animal(s, 'A', ['carnivorous']);
    const v = animal(s, 'B', ['shell']);
    const shell = cidOf(s, v, 'shell');
    s = run(s, { t: 'attack', by: 'A', predator: pred, target: v });
    expect(legalActions(s, 'B').map((x) => (x as { choice: string }).choice)).toEqual(['shell', 'accept']);
    s.feeding.food = 3; // food appears: the hidden animal still cannot eat
    s = run(s, { t: 'defend', by: 'B', choice: 'shell' });
    expect(s.animals[v].shelled).toBe(true);
    expect(s.animals[pred]).toMatchObject({ food: 0, carnivoreUsed: true });
    expect(s.log.some((e) => e.e === 'shellHidden')).toBe(true);
    expect(acts(s, 'B', 'takeFood')).toEqual([]);
    expect(canAttack(s, s.animals[pred], s.animals[v])).toBe(false);
    // B's animal starves: the shell goes to the middle of the table
    s = run(s, { t: 'takeFood', by: 'A', animal: pred });
    while (s.turn === 1) {
      const who = s.pending ? s.pending.who : s.players[s.current].id;
      const take = legalActions(s, who).find((x) => x.t === 'takeFood') ?? legalActions(s, who).find((x) => x.t === 'endTurn')!;
      s = run(s, take);
    }
    expect(s.animals[v]).toBeUndefined();
    expect(s.shells).toEqual([shell]);
    expect(s.log.some((e) => e.e === 'shellFreed' && e.card === shell)).toBe(true);
    expect(cardCount(s)).toBe(84);
    // next feeding: any player may move it onto an animal instead of taking food
    s = feeding(s, 2, 1);
    const mine = animal(s, 'B');
    const moves = acts(s, 'B', 'takeShell');
    expect(moves).toContainEqual({ t: 'takeShell', by: 'B', card: shell, animal: mine });
    s = run(s, { t: 'takeShell', by: 'B', card: shell, animal: mine });
    expect(s.animals[mine].traits.map((t) => t.trait)).toEqual(['shell']);
    expect(s.shells).toEqual([]);
    expect(s.current).toBe(0); // that was the move
  });

  it('is no help against Ambush', () => {
    let s = fly(feeding(table(2), 3));
    const v = animal(s, 'A', ['shell']);
    animal(s, 'A');
    const amb = animal(s, 'B', ['carnivorous', 'ambush']);
    s = run(s, { t: 'takeFood', by: 'A', animal: v }, { t: 'ambush', by: 'B', predator: amb });
    expect(s.animals[v]).toBeUndefined();
    expect(s.shells).toHaveLength(1);
  });
});

describe('Ink cloud', () => {
  it('escapes once per turn; the predator may attack again in a later sub-turn', () => {
    let s = feeding(table(2), 0);
    const pred = animal(s, 'A', ['carnivorous']);
    const v = animal(s, 'B', ['inkCloud']);
    s = run(s, { t: 'attack', by: 'A', predator: pred, target: v }, { t: 'defend', by: 'B', choice: 'ink' });
    expect(s.animals[v]).toMatchObject({ inkUsed: true, food: 0 });
    expect(s.animals[pred].carnivoreUsed).toBe(false);
    // B has nothing to do, A gets another sub-turn and attacks again: no ink this time
    expect(s.current).toBe(0);
    s = run(s, { t: 'attack', by: 'A', predator: pred, target: v });
    expect(s.animals[v]).toBeUndefined();
  });
});

describe('Metamorphose', () => {
  it('drops a trait that adds no food need and takes a blue token; never Carnivore, Big or a Trematode', () => {
    let s = feeding(table(2), 0);
    const a = animal(s, 'A', ['metamorphose', 'carnivorous', 'big', 'running']);
    const b = animal(s, 'A');
    link(s, 'trematode', a, b, 'B');
    expect(need(s.animals[a])).toBe(1 + 1 + 1 + 1);
    const cards = acts(s, 'A', 'metamorphose').map((x) => (x as { card: number }).card);
    expect(cards.sort()).toEqual([cidOf(s, a, 'metamorphose'), cidOf(s, a, 'running')].sort());
    s = run(s, { t: 'metamorphose', by: 'A', animal: a, card: cidOf(s, a, 'running') });
    expect(s.animals[a].traits.map((t) => t.trait)).toEqual(['metamorphose', 'carnivorous', 'big']);
    expect(s.animals[a]).toMatchObject({ food: 1, blue: 1 });
    expect(s.players[0].discard.length).toBe(1);
  });
});

describe('Viviparous', () => {
  it('once fed, the top card becomes a fed animal next to the parent; an empty deck makes it the last turn', () => {
    let s = feeding(table(2), 1);
    const v = animal(s, 'A', ['viviparous']);
    const h = animal(s, 'A', ['hibernation']);
    s.animals[h].hibernating = true;
    animal(s, 'B');
    s.deck = s.deck.slice(-1);
    const top = s.deck[0];
    s.animals[v].food = 1; // Viviparous needs 2: one more token feeds it
    s = run(s, { t: 'takeFood', by: 'A', animal: v });
    expect(s.log.find((e) => e.e === 'born')).toEqual({ e: 'born', by: 'A', parent: v, animal: top, last: true });
    // the last turn: hibernation no longer feeds, the game is over after this extinction
    expect(s.phase).toBe('gameOver');
    expect(s.players[0].animals).toEqual([v, top]);
    expect(s.animals[h]).toBeUndefined();
  });

  it('a pair card on the right side sends the newborn to the left', () => {
    let s = feeding(table(2), 3);
    const l = animal(s, 'A');
    const v = animal(s, 'A', ['viviparous']);
    const r = animal(s, 'A');
    animal(s, 'B');
    link(s, 'cooperation', v, r);
    s.animals[v].food = 1; // Viviparous needs 2: one more token feeds it
    s = run(s, { t: 'takeFood', by: 'A', animal: v });
    const baby = s.players[0].animals[1];
    expect(s.players[0].animals).toEqual([l, baby, v, r]);
    expect(s.animals[baby]).toMatchObject({ food: 1, blue: 1 });
  });
});

describe('Specialization', () => {
  it('a red token not from the bank, unless another animal has the same type; never both types', () => {
    let s = feeding(table(2), 0);
    const a = animal(s, 'A', ['specA']);
    const rival = animal(s, 'B', ['specA']);
    animal(s, 'B', ['specB']);
    expect(acts(s, 'A', 'specialize')).toEqual([]);
    delete s.animals[rival];
    s.players[1].animals = s.players[1].animals.filter((id) => id !== rival);
    s = run(s, { t: 'specialize', by: 'A', animal: a });
    expect(s.animals[a]).toMatchObject({ food: 1, blue: 0 });
    expect(s.log.some((e) => e.e === 'specialized' && e.trait === 'specA')).toBe(true);
    expect(canPlayTrait(s, 'A', 'specB', s.animals[a])).toBe(false);
  });

  it('house rule: once per feeding phase, even if the animal is still hungry', () => {
    let s = fly(feeding(table(2), 5));
    const a = animal(s, 'A', ['specA', 'big']);
    const b = animal(s, 'B');
    // with nothing else to do, each sub-turn closes by itself
    s = run(s, { t: 'specialize', by: 'A', animal: a });
    s = run(s, { t: 'takeFood', by: 'B', animal: b });
    expect(s.players[s.current].id).toBe('A');
    expect(s.animals[a]).toMatchObject({ food: 1, specUsed: true });
    expect(acts(s, 'A', 'specialize')).toEqual([]);
    expect(acts(s, 'A', 'takeFood')).toHaveLength(1);
  });
});

describe('Trematode', () => {
  it('goes on two neighbours of another player, +1 need each, scores for their owner', () => {
    let s = table(2);
    animal(s, 'A');
    const l = animal(s, 'B');
    const m = animal(s, 'B');
    const r = animal(s, 'B');
    const [tr] = hand(s, 'A', ['trematode+communication']);
    const pairs = legalActions(s, 'A')
      .filter((x) => x.t === 'playTrait' && x.cid === tr && x.side === 0)
      .map((x) => `${(x as { target: number }).target}-${(x as { target2: number }).target2}`);
    expect(pairs.sort()).toEqual([`${l}-${m}`, `${m}-${l}`, `${m}-${r}`, `${r}-${m}`].sort());
    s = run(s, { t: 'playTrait', by: 'A', cid: tr, side: 0, target: l, target2: m });
    expect([need(s.animals[l]), need(s.animals[m]), need(s.animals[r])]).toEqual([2, 2, 1]);
    // B's own pair cannot go into that gap any more
    expect(canPlayTrait(s, 'B', 'cooperation', s.animals[l], s.animals[m])).toBe(false);
    expect(scoreOf(s, 'B')).toMatchObject({ animals: 3, traits: 1, bonus: 2 });
  });

  it('cannot be dropped by Tail loss', () => {
    let s = feeding(table(2), 0);
    const pred = animal(s, 'A', ['carnivorous']);
    const v = animal(s, 'B', ['tailLoss']);
    const w = animal(s, 'B');
    link(s, 'trematode', v, w, 'A');
    s = run(s, { t: 'attack', by: 'A', predator: pred, target: v });
    const cards = legalActions(s, 'B').map((x) => (x as { card?: number }).card);
    expect(cards).toEqual([cidOf(s, v, 'tailLoss'), undefined]);
  });

  it('goes to the discard of whoever played it when an animal dies', () => {
    let s = feeding(table(2), 2);
    const pred = animal(s, 'A', ['carnivorous']);
    const v = animal(s, 'B');
    const w = animal(s, 'B');
    link(s, 'trematode', v, w, 'A');
    s = run(s, { t: 'attack', by: 'A', predator: pred, target: v });
    expect(s.links).toEqual([]);
    expect(need(s.animals[w])).toBe(1);
    expect(s.players[0].discard.length).toBe(1);
  });
});

describe('extra food need of expansion traits', () => {
  it('Intellect, Viviparous and Homeothermy each add +1 to need and to the score', () => {
    const s = table(2);
    const a = animal(s, 'A', ['intellect', 'carnivorous']);
    const b = animal(s, 'A', ['viviparous']);
    const c = animal(s, 'A', ['homeothermy']);
    expect([a, b, c].map((id) => need(s.animals[id]))).toEqual([3, 2, 2]);
    expect(scoreOf(s, 'A').bonus).toBe(4);
  });
});
