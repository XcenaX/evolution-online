import { describe, expect, it } from 'vitest';
import { apply, legalActions, viewFor, type GameState, type Intent } from '../src';
import { angler, animal, can, continents, endFeeding, events, feedingPlants, link, plant, plantOf, run, table, withPlants } from './harness';

const bare = (n = 2) => feedingPlants(withPlants(table(n)));
const bareFly = (n = 2) => feedingPlants(withPlants(table(n), 'fly'));
const take = (by: string, animal: number, plant: number): Intent => ({ t: 'takePlantFood', by, animal, plant });
/** Keeps the phase open whatever happens to the others. */
const hungry = (s: GameState, owner: string) => animal(s, owner, ['camouflage', 'big']);

describe('Carnivorous plant: the attack', () => {
  it('a player directs it at any animal instead of a move (p. 9)', () => {
    const s0 = bare();
    const v = animal(s0, 'B');
    hungry(s0, 'B');
    const p = plant(s0, 'carnivorous');
    const s = run(s0, { t: 'plantAttack', by: 'A', plant: p, target: v });
    expect(s.animals[v]).toBeUndefined();
    expect(plantOf(s, p)).toMatchObject({ food: 4, struck: true });
    expect(s.players[1].discard).toContain(v);
  });

  it('even at an own animal (rule 26)', () => {
    const s = bare();
    const v = animal(s, 'A');
    const p = plant(s, 'carnivorous');
    expect(can(s, 'A', { t: 'plantAttack', plant: p, target: v })).toBe(true);
  });

  it('only what a plain Carnivore could attack (p. 9)', () => {
    const s = bare();
    const p = plant(s, 'carnivorous', { traits: ['aquatic'] });
    for (const t of ['big', 'swimming', 'camouflage'] as const) {
      const v = animal(s, 'B', [t]);
      expect(can(s, 'A', { t: 'plantAttack', plant: p, target: v })).toBe(false);
    }
  });

  it('a burrower is safe once fed, a plain animal never', () => {
    const s = bare();
    const v = animal(s, 'B', ['burrowing']);
    s.animals[v].food = 1;
    const p = plant(s, 'carnivorous');
    expect(can(s, 'A', { t: 'plantAttack', plant: p, target: v })).toBe(false);
  });

  it('shelter protects (p. 9)', () => {
    const s = bare();
    const v = animal(s, 'B');
    s.animals[v].cover = true;
    const p = plant(s, 'carnivorous');
    expect(can(s, 'A', { t: 'plantAttack', plant: p, target: v })).toBe(false);
  });

  it('once per feeding phase (p. 9)', () => {
    const s0 = bare();
    const v = animal(s0, 'B');
    const w = animal(s0, 'B');
    hungry(s0, 'B');
    const p = plant(s0, 'carnivorous');
    const s = run(s0, { t: 'plantAttack', by: 'A', plant: p, target: v });
    expect(can(s, s.players[s.current].id, { t: 'plantAttack', plant: p, target: w })).toBe(false);
  });

  it('it is ready again next turn', () => {
    const s0 = bare();
    const v = animal(s0, 'B');
    const p = plant(s0, 'carnivorous');
    const s = endFeeding(run(s0, { t: 'plantAttack', by: 'A', plant: p, target: v }));
    expect(s.turn).toBe(2);
    expect(plantOf(s, p)!.struck).toBeFalsy();
  });

  it('it attacks at six tokens but gets no more (p. 9)', () => {
    const s0 = bare();
    const v = animal(s0, 'B');
    hungry(s0, 'B');
    const p = plant(s0, 'carnivorous', { food: 6 });
    const s = run(s0, { t: 'plantAttack', by: 'A', plant: p, target: v });
    expect(s.animals[v]).toBeUndefined();
    expect(plantOf(s, p)!.food).toBe(6);
  });

  it('it attacks with no tokens at all', () => {
    const s0 = bare();
    const v = animal(s0, 'B');
    const p = plant(s0, 'carnivorous', { food: 0 });
    expect(can(s0, 'A', { t: 'plantAttack', plant: p, target: v })).toBe(true);
  });

  it('tail loss: one token on the plant (p. 10)', () => {
    const s0 = bare();
    const v = animal(s0, 'B', ['tailLoss']);
    hungry(s0, 'B');
    const p = plant(s0, 'carnivorous', { food: 1 });
    let s = run(s0, { t: 'plantAttack', by: 'A', plant: p, target: v });
    expect(s.pending).toMatchObject({ kind: 'defense', who: 'B' });
    s = apply(s, { t: 'defend', by: 'B', choice: 'tailLoss', card: s.animals[v].traits[0].cid });
    expect(s.animals[v]).toBeDefined();
    expect(plantOf(s, p)!.food).toBe(2);
  });

  it('a Poisonous meal kills the plant at the extinction (p. 10)', () => {
    const s0 = bare();
    const v = animal(s0, 'B', ['poisonous']);
    const p = plant(s0, 'carnivorous', { food: 3 });
    let s = run(s0, { t: 'plantAttack', by: 'A', plant: p, target: v });
    if (s.pending) s = apply(s, { t: 'defend', by: 'B', choice: 'accept' });
    s = endFeeding(s);
    expect(plantOf(s, p)).toBeUndefined();
    expect(events(s, 'plantDied')).toMatchObject([{ reason: 'poison', kind: 'carnivorous' }]);
  });

  it('Running works against it', () => {
    const s0 = bare();
    const v = animal(s0, 'B', ['running']);
    hungry(s0, 'B');
    const p = plant(s0, 'carnivorous');
    const s = run(s0, { t: 'plantAttack', by: 'A', plant: p, target: v });
    expect(events(s, 'ran')).toHaveLength(1);
  });

  it('Mimicry turns it to another animal it could attack', () => {
    const s0 = bare();
    const v = animal(s0, 'B', ['mimicry']);
    const w = animal(s0, 'B');
    animal(s0, 'B', ['big']);
    hungry(s0, 'B');
    const p = plant(s0, 'carnivorous');
    const s = run(s0, { t: 'plantAttack', by: 'A', plant: p, target: v });
    expect(s.animals[w]).toBeUndefined();
    expect(s.animals[v]).toBeDefined();
    expect(plantOf(s, p)!.food).toBe(4);
  });

  it('Ink cloud saves the animal but gives the plant nothing back (rule 14)', () => {
    const s0 = bareFly();
    const v = animal(s0, 'B', ['inkCloud']);
    hungry(s0, 'B');
    const p = plant(s0, 'carnivorous');
    let s = run(s0, { t: 'plantAttack', by: 'A', plant: p, target: v });
    s = apply(s, { t: 'defend', by: 'B', choice: 'ink' });
    expect(s.animals[v]).toBeDefined();
    expect(plantOf(s, p)!.struck).toBe(true);
  });

  it('Stinging cells do nothing to a plant (rule 14)', () => {
    const s0 = bare();
    const v = animal(s0, 'B', ['cnidocytes']);
    hungry(s0, 'B');
    const p = plant(s0, 'carnivorous');
    const s = run(s0, { t: 'plantAttack', by: 'A', plant: p, target: v });
    expect(events(s, 'paralysed')).toHaveLength(0);
  });

  it('Flight: a plant with as many traits cannot reach it (p. 14)', () => {
    const s = bareFly();
    const v = animal(s, 'B', ['flight']);
    const p = plant(s, 'carnivorous', { traits: ['aquatic'] });
    expect(can(s, 'A', { t: 'plantAttack', plant: p, target: v })).toBe(false);
    const q = plant(s, 'carnivorous');
    expect(can(s, 'A', { t: 'plantAttack', plant: q, target: v })).toBe(true);
  });

  it('a Scavenger is paid for what a plant ate (p. 13), starting from the acting player', () => {
    const s0 = bare();
    const v = animal(s0, 'B');
    const sc = animal(s0, 'A', ['scavenger']);
    hungry(s0, 'B');
    const p = plant(s0, 'carnivorous');
    const s = run(s0, { t: 'plantAttack', by: 'A', plant: p, target: v });
    expect(s.animals[sc]).toMatchObject({ food: 1, blue: 1 });
  });

  it('a Fungus gets a token for an animal eaten by a plant (p. 8)', () => {
    const s0 = bare();
    const v = animal(s0, 'B');
    hungry(s0, 'B');
    const p = plant(s0, 'carnivorous');
    const f = plant(s0, 'fungi', { food: 1, traits: ['rootVegetable'] });
    const s = run(s0, { t: 'plantAttack', by: 'A', plant: p, target: v });
    expect(plantOf(s, f)!.food).toBe(2);
  });

  it('an ordinary predator still works as before next to all this', () => {
    const s0 = bare();
    const c = animal(s0, 'A', ['carnivorous']);
    const v = animal(s0, 'B');
    hungry(s0, 'B');
    plant(s0, 'carnivorous', { food: 0 });
    const s = run(s0, { t: 'attack', by: 'A', predator: c, target: v });
    expect(s.animals[c].food).toBe(2);
  });
});

describe('Carnivorous plant: the counter-attack', () => {
  it('the first taker is struck, it is mandatory (ruling 3)', () => {
    const s0 = bare();
    const a = animal(s0, 'A');
    animal(s0, 'A');
    const p = plant(s0, 'carnivorous');
    const s = run(s0, take('A', a, p));
    expect(s.animals[a]).toBeUndefined();
    expect(plantOf(s, p)).toMatchObject({ food: 4, struck: true });
    expect(events(s, 'plantAttack')).toMatchObject([{ counter: true, plant: p, target: a }]);
  });

  it('the next takers eat in peace: once per phase (ruling 3)', () => {
    const s0 = bare();
    const a = animal(s0, 'A');
    const b = animal(s0, 'A');
    hungry(s0, 'A');
    const p = plant(s0, 'carnivorous');
    let s = run(s0, take('A', a, p));
    // B has nothing to do: the sub-turn is A's again
    expect(s.players[s.current].id).toBe('A');
    s = run(s, take('A', b, p));
    expect(s.animals[b].food).toBe(1);
    expect(events(s, 'plantAttack')).toHaveLength(1);
  });

  it('nobody has to eat from it (ruling 2)', () => {
    const s = bare();
    animal(s, 'A');
    plant(s, 'carnivorous');
    expect(can(s, 'A', { t: 'endTurn' })).toBe(true);
  });

  it('an animal it spared leaves hungry: the phase just ends (ruling 2)', () => {
    const s0 = bare();
    const a = animal(s0, 'A');
    plant(s0, 'carnivorous');
    const s = endFeeding(s0);
    expect(s.animals[a]).toBeUndefined();
    expect(events(s, 'died')).toMatchObject([{ reason: 'hunger' }]);
  });

  it('nobody has to eat from a struck one either: the ruling holds all phase', () => {
    const s = bare();
    animal(s, 'A');
    const p = plant(s, 'carnivorous');
    s.plants!.table.find((x) => x.id === p)!.struck = true;
    expect(can(s, 'A', { t: 'endTurn' })).toBe(true);
    expect(can(s, 'A', { t: 'takePlantFood', plant: p })).toBe(true);
  });

  it('the player to the right picks the one trait it ignores (p. 9)', () => {
    const s0 = bare(3);
    const a = animal(s0, 'A', ['running', 'tailLoss']);
    animal(s0, 'A');
    const p = plant(s0, 'carnivorous');
    const s = run(s0, take('A', a, p));
    // seats A, B, C: to the right of A is C
    expect(s.pending).toMatchObject({ kind: 'counter', who: 'C', plant: p, target: a, options: ['running', 'tailLoss'] });
    expect(legalActions(s, 'C')).toEqual([
      { t: 'counterIgnore', by: 'C', trait: 'running' },
      { t: 'counterIgnore', by: 'C', trait: 'tailLoss' },
    ]);
    const after = apply(s, { t: 'counterIgnore', by: 'C', trait: 'running' });
    expect(events(after, 'ran')).toHaveLength(0);
  });

  it('a lone defence is ignored without asking', () => {
    const s0 = bare();
    const a = animal(s0, 'A', ['running']);
    animal(s0, 'A');
    const p = plant(s0, 'carnivorous');
    const s = run(s0, take('A', a, p));
    expect(s.pending).toBeNull();
    expect(s.animals[a]).toBeUndefined();
    expect(events(s, 'ran')).toHaveLength(0);
  });

  it('it may ignore a static defence: the only one (p. 9)', () => {
    const s0 = bare();
    const a = animal(s0, 'A', ['big']);
    animal(s0, 'A');
    const p = plant(s0, 'carnivorous');
    const s = run(s0, take('A', a, p));
    expect(s.animals[a]).toBeUndefined();
    expect(events(s, 'plantAttack')).toMatchObject([{ ignore: 'big' }]);
  });

  it('two static defences stop it, and that spends nothing (rule 14)', () => {
    const s0 = bare();
    const a = animal(s0, 'A', ['big', 'camouflage']);
    hungry(s0, 'A');
    const p = plant(s0, 'carnivorous');
    const s = run(s0, take('A', a, p));
    expect(s.animals[a].food).toBe(1);
    expect(plantOf(s, p)!.struck).toBeFalsy();
  });

  it('a survivor gets its token (p. 9)', () => {
    const s0 = bare();
    const a = animal(s0, 'A', ['tailLoss', 'running']);
    hungry(s0, 'A');
    const p = plant(s0, 'carnivorous');
    let s = run(s0, take('A', a, p));
    // B, to the right of A, makes it ignore Running
    s = apply(s, { t: 'counterIgnore', by: 'B', trait: 'running' });
    s = apply(s, { t: 'defend', by: 'A', choice: 'tailLoss', card: s.animals[a].traits[0].cid });
    expect(s.animals[a].food).toBe(1);
    // 2 − 1 taken + 1 for the tail
    expect(plantOf(s, p)!.food).toBe(2);
  });

  it('an unsuccessful counter-attack spends it as well (p. 9)', () => {
    const s0 = bare();
    const a = animal(s0, 'A', ['tailLoss']);
    const b = animal(s0, 'A');
    hungry(s0, 'A');
    const p = plant(s0, 'carnivorous');
    s0.animals[a].traits.push({ cid: 901, trait: 'mimicry' });
    let s = run(s0, take('A', a, p));
    s = apply(s, { t: 'counterIgnore', by: 'B', trait: 'mimicry' });
    s = apply(s, { t: 'defend', by: 'A', choice: 'tailLoss', card: 901 });
    expect(plantOf(s, p)!.struck).toBe(true);
    expect(s.animals[b]).toBeDefined();
  });

  it('a sheltered taker is not struck at all (p. 9)', () => {
    const s0 = bare();
    const a = animal(s0, 'A');
    hungry(s0, 'A');
    s0.animals[a].cover = true;
    const p = plant(s0, 'carnivorous');
    const s = run(s0, take('A', a, p));
    expect(s.animals[a].food).toBe(1);
    expect(plantOf(s, p)!.struck).toBeFalsy();
  });

  it('Shell: hidden, so no token, and the strike is spent (rule 14)', () => {
    const s0 = bareFly();
    const a = animal(s0, 'A', ['shell', 'running']);
    hungry(s0, 'A');
    const p = plant(s0, 'carnivorous');
    let s = run(s0, take('A', a, p));
    s = apply(s, { t: 'counterIgnore', by: 'B', trait: 'running' });
    s = apply(s, { t: 'defend', by: 'A', choice: 'shell' });
    expect(s.animals[a]).toMatchObject({ food: 0, shelled: true });
    expect(plantOf(s, p)!.food).toBe(2);
  });

  it('Intellect ignores the counter-attack (p. 13), once', () => {
    const s0 = bareFly();
    const a = animal(s0, 'A', ['intellect']);
    hungry(s0, 'A');
    const p = plant(s0, 'carnivorous');
    expect(can(s0, 'A', { t: 'takePlantFood', animal: a, plant: p, ignore: 'counter' })).toBe(true);
    const s = run(s0, { t: 'takePlantFood', by: 'A', animal: a, plant: p, ignore: 'counter' });
    expect(s.animals[a].food).toBe(1);
    expect(s.animals[a].intellectUsed).toBe(true);
    expect(plantOf(s, p)!.struck).toBeFalsy();
  });

  it('Communication brings the partner to the same plant, peacefully if it already struck', () => {
    const s0 = bare();
    const a = animal(s0, 'A', ['big', 'camouflage']);
    const b = animal(s0, 'A');
    hungry(s0, 'A');
    link(s0, 'communication', a, b);
    const p = plant(s0, 'carnivorous', { food: 3 });
    s0.plants!.table.find((x) => x.id === p)!.struck = true;
    const s = run(s0, take('A', a, p));
    expect(s.animals[b].food).toBe(1);
    expect(plantOf(s, p)!.food).toBe(1);
  });
});

describe('Time to Fly on plants', () => {
  it('Intellect passes one bar on a plant, of any animal (p. 13)', () => {
    const s0 = bareFly();
    const a = animal(s0, 'A', ['intellect']);
    const p = plant(s0, 'grass', { traits: ['aquatic'] });
    expect(can(s0, 'A', { t: 'takePlantFood', animal: a, plant: p, ignore: undefined })).toBe(false);
    expect(can(s0, 'A', { t: 'takePlantFood', animal: a, plant: p, ignore: 'aquatic' })).toBe(true);
  });

  it('Intellect cannot pass two bars', () => {
    const s = bareFly();
    const a = animal(s, 'A', ['intellect']);
    const p = plant(s, 'grass', { traits: ['aquatic', 'tree'] });
    expect(can(s, 'A', { t: 'takePlantFood', animal: a, plant: p })).toBe(false);
  });

  it('a predator with Intellect may ignore the missing apple (rule 21)', () => {
    const s = bareFly();
    const a = animal(s, 'A', ['carnivorous', 'intellect']);
    const p = plant(s, 'grass');
    expect(can(s, 'A', { t: 'takePlantFood', animal: a, plant: p, ignore: 'noFruit' })).toBe(true);
  });

  it('Intellect may ignore Officinalis (rule 39)', () => {
    const s0 = bareFly();
    const a = animal(s0, 'A', ['intellect']);
    hungry(s0, 'A');
    const p = plant(s0, 'grass', { traits: ['officinalis'] });
    const s = run(s0, { t: 'takePlantFood', by: 'A', animal: a, plant: p, ignore: 'officinalis' });
    expect(s.animals[a].drugged).toBeUndefined();
  });

  it('Specialization names a plant when played, and only then (p. 14)', () => {
    const s0 = withPlants(table(2), 'fly');
    s0.phase = 'development';
    const a = animal(s0, 'A');
    const p = plant(s0, 'grass');
    const q = plant(s0, 'perennial');
    s0.cards[100] = 'flight+specA';
    s0.players[0].hand.push(100);
    expect(can(s0, 'A', { t: 'playTrait', cid: 100, side: 1, target: a, plant: p })).toBe(true);
    expect(can(s0, 'A', { t: 'playTrait', cid: 100, side: 1, target: a, plant: undefined })).toBe(false);
    s0.players[1].hand.push(101);
    s0.cards[101] = 'running';
    const s = run(s0, { t: 'playTrait', by: 'A', cid: 100, side: 1, target: a, plant: q });
    expect(s.animals[a].traits).toEqual([{ cid: 100, trait: 'specA', plant: q }]);
  });

  const bound = (s: GameState, owner: string, plantId: number) => {
    const a = animal(s, owner);
    s.animals[a].traits.push({ cid: 900 + a, trait: 'specA', plant: plantId });
    return a;
  };

  it('a bound animal eats from its plant only, past all its traits (p. 14)', () => {
    const s = bareFly();
    const mine = plant(s, 'grass', { traits: ['aquatic', 'rootVegetable'] });
    const other = plant(s, 'grass');
    const a = bound(s, 'A', mine);
    expect(can(s, 'A', { t: 'takePlantFood', animal: a, plant: mine })).toBe(true);
    expect(can(s, 'A', { t: 'takePlantFood', animal: a, plant: other })).toBe(false);
  });

  it('it is not struck by its own plant (p. 14)', () => {
    const s0 = bareFly();
    const p = plant(s0, 'carnivorous');
    const a = bound(s0, 'A', p);
    hungry(s0, 'A');
    const s = run(s0, take('A', a, p));
    expect(s.animals[a].food).toBe(1);
    expect(plantOf(s, p)!.struck).toBeFalsy();
  });

  it('it may take Officinalis or not (rule 20)', () => {
    const s0 = bareFly();
    const p = plant(s0, 'grass', { traits: ['officinalis'] });
    const a = bound(s0, 'A', p);
    expect(can(s0, 'A', { t: 'takePlantFood', animal: a, plant: p, ignore: undefined })).toBe(true);
    expect(can(s0, 'A', { t: 'takePlantFood', animal: a, plant: p, ignore: 'officinalis' })).toBe(true);
  });

  it('there is no food out of nowhere in a plants game (rule 20)', () => {
    const s = bareFly();
    const a = animal(s, 'A', ['specA']);
    expect(can(s, 'A', { t: 'specialize', animal: a })).toBe(false);
  });

  it('the plant dies: the card goes to the owner’s discard (p. 14)', () => {
    const s0 = bareFly();
    const p = plant(s0, 'grass', { food: 0 });
    plant(s0, 'perennial', { food: 1 });
    const a = bound(s0, 'A', p);
    s0.animals[a].food = 1;
    s0.plants!.deck = ['grass'];
    const s = endFeeding(s0);
    expect(s.animals[a].traits).toEqual([]);
    expect(s.players[0].discard).toContain(900 + a);
    expect(events(s, 'specDropped')).toHaveLength(1);
  });

  it('Ambush fires on food from a plant; the token stays on it if eaten (rule 13)', () => {
    const s0 = bareFly();
    const a = animal(s0, 'A');
    hungry(s0, 'A');
    const am = animal(s0, 'B', ['carnivorous', 'ambush']);
    const p = plant(s0, 'succulent');
    let s = run(s0, take('A', a, p));
    expect(s.pending).toMatchObject({ kind: 'ambush', who: 'B', target: a });
    s = apply(s, { t: 'ambush', by: 'B', predator: am });
    // a bare animal always gets its owner's answer with Time to Fly
    s = apply(s, { t: 'defend', by: 'A', choice: 'accept' });
    expect(s.animals[a]).toBeUndefined();
    expect(plantOf(s, p)!.food).toBe(3);
  });

  it('shelter closes Ambush too (rule 13)', () => {
    const s0 = bareFly();
    const a = animal(s0, 'A');
    hungry(s0, 'A');
    s0.animals[a].cover = true;
    animal(s0, 'B', ['carnivorous', 'ambush']);
    const p = plant(s0, 'succulent');
    const s = run(s0, take('A', a, p));
    expect(s.pending).toBeNull();
    expect(s.animals[a].food).toBe(1);
  });

  it('Anglerfish answers a plant and takes a token from it (rule 7)', () => {
    const s0 = bareFly();
    const ang = angler(s0, 'B');
    hungry(s0, 'B');
    const p = plant(s0, 'carnivorous');
    const s = run(s0, { t: 'plantAttack', by: 'A', plant: p, target: ang });
    expect(s.animals[ang]).toBeDefined();
    expect(s.animals[ang].food).toBe(1);
    expect(s.animals[ang].traits[0]).toMatchObject({ trait: 'carnivorous', innate: true });
    expect(plantOf(s, p)!.food).toBe(1);
    expect(events(s, 'anglerPlant')).toMatchObject([{ ok: true }]);
  });

  it('Anglerfish cannot reach an empty plant: revealed, and eaten (rule 7)', () => {
    const s0 = bareFly();
    const ang = angler(s0, 'B');
    hungry(s0, 'B');
    const p = plant(s0, 'carnivorous', { food: 0 });
    let s = run(s0, { t: 'plantAttack', by: 'A', plant: p, target: ang });
    if (s.pending) s = apply(s, { t: 'defend', by: 'B', choice: 'accept' });
    expect(events(s, 'anglerPlant')).toMatchObject([{ ok: false }]);
    expect(s.animals[ang]).toBeUndefined();
  });

  it('Anglerfish defends an empty neighbour against a plant', () => {
    const s0 = bareFly();
    const ang = angler(s0, 'B');
    const v = animal(s0, 'B');
    hungry(s0, 'B');
    const p = plant(s0, 'carnivorous');
    let s = run(s0, { t: 'plantAttack', by: 'A', plant: p, target: v });
    expect(s.pending).toMatchObject({ kind: 'defense', who: 'B' });
    s = apply(s, { t: 'defend', by: 'B', choice: 'anglerPlant', angler: ang });
    expect(s.animals[v]).toBeDefined();
    expect(s.animals[ang].food).toBe(1);
  });

  it('the answer stays hidden from other players', () => {
    const s0 = bareFly();
    angler(s0, 'B');
    const v = animal(s0, 'B');
    hungry(s0, 'B');
    const p = plant(s0, 'carnivorous');
    const s = run(s0, { t: 'plantAttack', by: 'A', plant: p, target: v });
    const opts = (viewFor(s, 'A').pending as Extract<GameState['pending'], { kind: 'defense' }>).options;
    expect(opts.map((o) => o.t)).toEqual(['accept']);
  });

  it('with Time to Fly a plant waits for the owner of any bare animal (the bluff)', () => {
    const s0 = bareFly();
    const v = animal(s0, 'B');
    hungry(s0, 'B');
    const p = plant(s0, 'carnivorous');
    const s = run(s0, { t: 'plantAttack', by: 'A', plant: p, target: v });
    expect(s.pending).toMatchObject({ kind: 'defense', who: 'B' });
  });

  it('gambler: an Anglerfish shields nobody but itself against a plant too (rule 18)', () => {
    const s0 = bareFly();
    s0.gambler = true;
    angler(s0, 'B');
    const v = animal(s0, 'B');
    hungry(s0, 'B');
    const p = plant(s0, 'carnivorous');
    const s = run(s0, { t: 'plantAttack', by: 'A', plant: p, target: v });
    const d = s.pending as Extract<GameState['pending'], { kind: 'defense' }>;
    expect(d.options.map((o) => o.t)).toEqual(['accept']);
  });

  it('a drugged Anglerfish stays hidden (rule 39)', () => {
    const s0 = bareFly();
    const ang = angler(s0, 'B');
    s0.animals[ang].drugged = true;
    hungry(s0, 'B');
    const p = plant(s0, 'carnivorous');
    let s = run(s0, { t: 'plantAttack', by: 'A', plant: p, target: ang });
    if (s.pending) s = apply(s, { t: 'defend', by: 'B', choice: 'accept' });
    expect(s.animals[ang]).toBeUndefined();
  });

  it('Homeothermy takes from a plant it may eat from (rule 15)', () => {
    const s0 = bare();
    s0.sets = ['base', 'gift', 'plants'];
    const a = animal(s0, 'A', ['homeothermy']);
    hungry(s0, 'A');
    const p = plant(s0, 'perennial');
    const s = run(s0, take('A', a, p), { t: 'homeothermy', by: 'A', animal: a, plant: p });
    expect(s.animals[a].food).toBe(2);
    expect(plantOf(s, p)!.food).toBe(1);
  });
});

describe('Continents with plants', () => {
  const bareCont = (n = 2) => {
    const s = withPlants(table(n), 'continents');
    s.phase = 'feeding';
    s.current = 0;
    s.feeding = { food: 3, banks: { laurasia: 0, gondwana: 0, ocean: 3 }, dice: [], mainDone: false, acted: false, idleStreak: 0 };
    return s;
  };

  it('animals eat and hide only on their own continent (p. 15)', () => {
    const s = bareCont();
    const a = animal(s, 'A', [], 'laurasia');
    const here = plant(s, 'succulent', { loc: 'laurasia' });
    const there = plant(s, 'succulent', { loc: 'gondwana' });
    expect(can(s, 'A', { t: 'takePlantFood', animal: a, plant: here })).toBe(true);
    expect(can(s, 'A', { t: 'takePlantFood', animal: a, plant: there })).toBe(false);
    expect(can(s, 'A', { t: 'takeCover', animal: a, plant: there })).toBe(false);
  });

  it('the Ocean has its bank and no plants (p. 14-15)', () => {
    const s = bareCont();
    const a = animal(s, 'A', [], 'ocean');
    const p = plant(s, 'succulent', { loc: 'laurasia' });
    expect(can(s, 'A', { t: 'takeFood', animal: a })).toBe(true);
    expect(can(s, 'A', { t: 'takePlantFood', animal: a, plant: p })).toBe(false);
    expect(can(s, 'A', { t: 'takeCover', animal: a })).toBe(false);
  });

  it('a Carnivorous plant attacks only on its continent (p. 15)', () => {
    const s = bareCont();
    const near = animal(s, 'B', [], 'laurasia');
    const far = animal(s, 'B', [], 'gondwana');
    const sea = animal(s, 'B', [], 'ocean');
    const p = plant(s, 'carnivorous', { loc: 'laurasia' });
    expect(can(s, 'A', { t: 'plantAttack', plant: p, target: near })).toBe(true);
    expect(can(s, 'A', { t: 'plantAttack', plant: p, target: far })).toBe(false);
    expect(can(s, 'A', { t: 'plantAttack', plant: p, target: sea })).toBe(false);
  });

  it('the first action fixes the location of the sub-turn, as ever', () => {
    const s0 = bareCont();
    // Grazing keeps the sub-turn open after the meal
    const a = animal(s0, 'A', ['big', 'grazing'], 'laurasia');
    const b = animal(s0, 'A', ['hibernation'], 'gondwana');
    const p = plant(s0, 'perennial', { loc: 'laurasia' });
    plant(s0, 'perennial', { loc: 'gondwana' });
    const s = run(s0, take('A', a, p));
    expect(s.feeding.loc).toBe('laurasia');
    expect(can(s, 'A', { t: 'hibernate', animal: b })).toBe(false);
    expect(can(s, 'A', { t: 'graze', animal: a, plant: p })).toBe(true);
  });

  it('Mycorrhiza stays on one continent (p. 15)', () => {
    const s = withPlants(table(2), 'continents');
    s.phase = 'development';
    const a = plant(s, 'grass', { loc: 'laurasia' });
    const b = plant(s, 'grass', { loc: 'gondwana' });
    const c = plant(s, 'grass', { loc: 'laurasia' });
    s.cards[100] = 'mycorrhiza+swimming';
    s.players[0].hand.push(100);
    expect(can(s, 'A', { t: 'playPlantTrait', cid: 100, plant: a, plant2: b })).toBe(false);
    expect(can(s, 'A', { t: 'playPlantTrait', cid: 100, plant: a, plant2: c })).toBe(true);
  });

  it('a Parasite lies on the continent of its host', () => {
    const s0 = withPlants(table(2), 'continents');
    s0.phase = 'development';
    const a = plant(s0, 'grass', { loc: 'laurasia' });
    s0.cards[100] = 'parasitic';
    s0.players[0].hand.push(100);
    s0.cards[101] = 'running';
    s0.players[1].hand.push(101);
    const s = run(s0, { t: 'playPlantTrait', by: 'A', cid: 100, plant: a });
    expect(s.plants!.table[1].loc).toBe('laurasia');
  });

  it('new plants start where there are fewer, Parasites uncounted (p. 15)', () => {
    const s0 = bareCont();
    const h = plant(s0, 'grass', { loc: 'laurasia', food: 1 });
    plant(s0, 'grass', { loc: 'gondwana', food: 1 });
    plant(s0, 'grass', { loc: 'gondwana', food: 1 });
    plant(s0, 'parasitic', { loc: 'laurasia', host: h });
    plant(s0, 'parasitic', { loc: 'laurasia', host: h });
    s0.plants!.deck = ['perennial'];
    s0.feeding = { ...s0.feeding, food: 0, banks: { laurasia: 0, gondwana: 0, ocean: 0 } };
    const s = endFeeding(s0);
    expect(s.pending).toBeNull();
    expect(s.plants!.table.at(-1)).toMatchObject({ kind: 'perennial', loc: 'laurasia' });
  });

  it('as many on both: the First player chooses (p. 15)', () => {
    const s0 = bareCont();
    plant(s0, 'grass', { loc: 'laurasia', food: 1 });
    plant(s0, 'grass', { loc: 'gondwana', food: 1 });
    s0.plants!.deck = ['perennial'];
    s0.feeding = { ...s0.feeding, food: 0, banks: { laurasia: 0, gondwana: 0, ocean: 0 } };
    let s = endFeeding(s0);
    expect(s.pending).toMatchObject({ kind: 'growFirst', who: 'A' });
    const turn = s.turn;
    s = apply(s, { t: 'growFirst', by: 'A', loc: 'gondwana' });
    expect(s.plants!.table.at(-1)).toMatchObject({ kind: 'perennial', loc: 'gondwana' });
    expect(s.turn).toBe(turn + 1);
    expect(s.pending).toBeNull();
  });

  it('several new plants go to the continents in turn (rule 40)', () => {
    const s0 = bareCont(4);
    plant(s0, 'grass', { loc: 'laurasia', food: 1 });
    plant(s0, 'grass', { loc: 'gondwana', food: 1 });
    plant(s0, 'grass', { loc: 'gondwana', food: 1 });
    s0.plants!.deck = ['perennial', 'legume', 'fruits'];
    s0.feeding = { ...s0.feeding, food: 0, banks: { laurasia: 0, gondwana: 0, ocean: 0 } };
    const s = endFeeding(s0);
    expect(s.plants!.table.slice(-3).map((p) => p.loc)).toEqual(['laurasia', 'gondwana', 'laurasia']);
  });

  it('an Aedificator feeds every plant of its location in the growth phase (p. 15)', () => {
    const s0 = continents(table(2));
    withPlants(s0, 'continents');
    s0.phase = 'feeding';
    s0.feeding = { food: 0, banks: { laurasia: 0, gondwana: 0, ocean: 0 }, dice: [], mainDone: false, acted: false, idleStreak: 0 };
    const a = animal(s0, 'A', ['aedificator'], 'laurasia');
    s0.animals[a].food = 1;
    const p = plant(s0, 'fungi', { loc: 'laurasia', food: 1 });
    const q = plant(s0, 'perennial', { loc: 'laurasia', food: 5 });
    const r = plant(s0, 'fungi', { loc: 'gondwana', food: 1 });
    const s = endFeeding(s0);
    expect(plantOf(s, p)!.food).toBe(2);
    expect(plantOf(s, q)!.food).toBe(5);
    expect(plantOf(s, r)!.food).toBe(1);
  });
});
