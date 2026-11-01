import { describe, expect, it } from 'vitest';
import { HUNGRY_MUST_TAKE_SHELTER, apply, canAttack, isFed, legalActions, need, viewFor, type GameState } from '../src';
import { animal, can, endFeeding, events, feedingPlants, hand, link, myco, plant, plantOf, run, table, withPlants } from './harness';

const bare = (n = 2) => feedingPlants(withPlants(table(n)));

describe('plants: development', () => {
  const dev = () => {
    const s = withPlants(table(2));
    s.phase = 'development';
    return s;
  };

  it('a plant card goes on a plant, as an animal, or on an own animal by its animal side (p. 3)', () => {
    const s = dev();
    const p = plant(s, 'grass');
    const a = animal(s, 'A');
    const [c] = hand(s, 'A', ['aquatic+burrowing']);
    expect(can(s, 'A', { t: 'playPlantTrait', cid: c, plant: p })).toBe(true);
    expect(can(s, 'A', { t: 'playAnimal', cid: c })).toBe(true);
    expect(can(s, 'A', { t: 'playTrait', cid: c, side: 0, target: a })).toBe(true);
  });

  it('no two same traits on a plant (p. 4), others are fine', () => {
    const s = dev();
    const p = plant(s, 'grass', { traits: ['aquatic'] });
    const [c, d] = hand(s, 'A', ['aquatic+burrowing', 'honey+big']);
    expect(can(s, 'A', { t: 'playPlantTrait', cid: c, plant: p })).toBe(false);
    expect(can(s, 'A', { t: 'playPlantTrait', cid: d, plant: p })).toBe(true);
  });

  it('Tree and Spiky bring their shelters at once (p. 10)', () => {
    const s0 = dev();
    const p = plant(s0, 'grass');
    const [c, d] = hand(s0, 'A', ['spiky+communication', 'tree+carnivorous']);
    hand(s0, 'B', ['running']);
    let s = run(s0, { t: 'playPlantTrait', by: 'A', cid: c, plant: p });
    expect(plantOf(s, p)!.covers).toBe(3);
    s = run(s, { t: 'pass', by: 'B' }, { t: 'playPlantTrait', by: 'A', cid: d, plant: p });
    expect(plantOf(s, p)!.covers).toBe(4);
  });

  it('a card played on a plant leaves the hand and goes nowhere near the discard', () => {
    const s0 = dev();
    const p = plant(s0, 'grass');
    const [c] = hand(s0, 'A', ['honey+big']);
    hand(s0, 'B', ['running']);
    const s = run(s0, { t: 'playPlantTrait', by: 'A', cid: c, plant: p });
    expect(s.players[0].hand).not.toContain(c);
    expect(plantOf(s, p)!.traits).toEqual([{ cid: c, trait: 'honey' }]);
  });
});

describe('plants: bars', () => {
  const eats = (s: GameState, a: number, p: number) => can(s, 'A', { t: 'takePlantFood', animal: a, plant: p });

  it('Aquatic feeds only swimmers; swimmers eat elsewhere too (p. 10, 13)', () => {
    const s = bare();
    const swim = animal(s, 'A', ['swimming']);
    const dry = animal(s, 'A');
    const wet = plant(s, 'grass', { traits: ['aquatic'] });
    const plain = plant(s, 'grass');
    expect(eats(s, swim, wet)).toBe(true);
    expect(eats(s, dry, wet)).toBe(false);
    expect(eats(s, swim, plain)).toBe(true);
  });

  it('Tree feeds the big and the flying (p. 10)', () => {
    const s = bare();
    const big = animal(s, 'A', ['big']);
    const fly = animal(s, 'A', ['flight']);
    const dry = animal(s, 'A');
    const t = plant(s, 'grass', { traits: ['tree'] });
    expect(eats(s, big, t)).toBe(true);
    expect(eats(s, fly, t)).toBe(true);
    expect(eats(s, dry, t)).toBe(false);
  });

  it('Root vegetable feeds burrowers (p. 10)', () => {
    const s = bare();
    const b = animal(s, 'A', ['burrowing']);
    const dry = animal(s, 'A');
    const t = plant(s, 'grass', { traits: ['rootVegetable'] });
    expect(eats(s, b, t)).toBe(true);
    expect(eats(s, dry, t)).toBe(false);
  });

  it('all the bars must be passed (rule 27)', () => {
    const s = bare();
    const a = animal(s, 'A', ['swimming']);
    const t = plant(s, 'grass', { traits: ['aquatic', 'rootVegetable'] });
    expect(eats(s, a, t)).toBe(false);
    s.animals[a].traits.push({ cid: 999, trait: 'burrowing' });
    expect(eats(s, a, t)).toBe(true);
  });

  it('a predator may eat Protein rich without an apple (p. 12)', () => {
    const s = bare();
    const c = animal(s, 'A', ['carnivorous']);
    expect(eats(s, c, plant(s, 'grass', { traits: ['proteinRich'] }))).toBe(true);
  });
});

describe('plants: shelter', () => {
  it('any animal takes one from any plant, even one it cannot eat from (p. 5)', () => {
    const s0 = bare();
    const a = animal(s0, 'A');
    animal(s0, 'A');
    const p = plant(s0, 'succulent', { traits: ['aquatic'], covers: 2 });
    const s = run(s0, { t: 'takeCover', by: 'A', animal: a, plant: p });
    expect(s.animals[a].cover).toBe(true);
    expect(plantOf(s, p)!.covers).toBe(1);
  });

  it('it is a main action: nothing else in that sub-turn', () => {
    const s0 = bare();
    const a = animal(s0, 'A');
    const b = animal(s0, 'B');
    const p = plant(s0, 'succulent');
    const s = run(s0, { t: 'takeCover', by: 'A', animal: a, plant: p });
    expect(s.players[s.current].id).toBe('B');
    expect(s.animals[b].food).toBe(0);
  });

  it('one token on an animal (rule 11)', () => {
    const s = bare();
    const a = animal(s, 'A');
    s.animals[a].cover = true;
    expect(can(s, 'A', { t: 'takeCover', animal: a })).toBe(false);
  });

  it('nothing attacks a sheltered animal, not even with Intellect (p. 5)', () => {
    const s = bare();
    const c = animal(s, 'A', ['carnivorous', 'intellect']);
    const t = animal(s, 'B');
    expect(can(s, 'A', { t: 'attack', predator: c, target: t })).toBe(true);
    s.animals[t].cover = true;
    expect(can(s, 'A', { t: 'attack', predator: c, target: t })).toBe(false);
    expect(canAttack(s, s.animals[c], s.animals[t])).toBe(false);
  });

  it('a sheltered animal goes on eating and hunting', () => {
    const s = bare();
    const c = animal(s, 'A', ['carnivorous']);
    const t = animal(s, 'B');
    plant(s, 'succulent');
    s.animals[c].cover = true;
    expect(can(s, 'A', { t: 'attack', predator: c, target: t })).toBe(true);
    expect(can(s, 'A', { t: 'takePlantFood', animal: c })).toBe(true);
  });

  it('a fed animal need not take it (ruling 1)', () => {
    const s = bare();
    const a = animal(s, 'A');
    s.animals[a].food = 1;
    plant(s, 'succulent', { food: 0 });
    expect(can(s, 'A', { t: 'takeCover', animal: a })).toBe(true);
    expect(can(s, 'A', { t: 'endTurn' })).toBe(true);
  });

  it('a hungry animal that cannot reach food must, by the named constant', () => {
    const s = bare();
    animal(s, 'A');
    plant(s, 'succulent', { food: 0 });
    expect(HUNGRY_MUST_TAKE_SHELTER).toBe(true);
    expect(can(s, 'A', { t: 'endTurn' })).toBe(false);
  });

  it('…but not when it could only eat from a Carnivorous plant (ruling 2)', () => {
    const s = bare();
    animal(s, 'A');
    plant(s, 'succulent', { food: 0 });
    plant(s, 'carnivorous');
    expect(can(s, 'A', { t: 'endTurn' })).toBe(true);
  });

  it('a plant that lost its food still lives if it is empty only of shelters', () => {
    const s0 = bare();
    const a = animal(s0, 'A');
    s0.animals[a].food = 1;
    const p = plant(s0, 'succulent', { food: 2 });
    const s = endFeeding(run(s0, { t: 'takeCover', by: 'A', animal: a, plant: p }));
    expect(plantOf(s, p)!.covers).toBe(1);
  });
});

describe('plants: Protein rich', () => {
  it('a red token and a blue one (p. 12)', () => {
    const s0 = bare();
    const a = animal(s0, 'A', ['big']);
    animal(s0, 'A');
    const p = plant(s0, 'grass', { traits: ['proteinRich'] });
    const s = run(s0, { t: 'takePlantFood', by: 'A', animal: a, plant: p });
    expect(s.animals[a]).toMatchObject({ food: 2, blue: 1 });
    expect(plantOf(s, p)!.food).toBe(1);
  });

  it('the blue token is lost on a fed animal, kept in empty fat (rule 38)', () => {
    const s0 = bare();
    const a = animal(s0, 'A', ['fatTissue']);
    animal(s0, 'A');
    const p = plant(s0, 'grass', { traits: ['proteinRich'] });
    const s = run(s0, { t: 'takePlantFood', by: 'A', animal: a, plant: p });
    expect(s.animals[a].food).toBe(1);
    expect(s.animals[a].traits[0].fat).toBe(true);
  });
});

describe('plants: Honey plant', () => {
  it('draws a random card from the fuller hand (p. 11)', () => {
    const s0 = bare();
    const a = animal(s0, 'A');
    animal(s0, 'A');
    const p = plant(s0, 'grass', { traits: ['honey'] });
    hand(s0, 'B', ['running', 'mimicry']);
    const s = run(s0, { t: 'takePlantFood', by: 'A', animal: a, plant: p });
    expect(s.players[0].hand).toHaveLength(1);
    expect(s.players[1].hand).toHaveLength(1);
    expect(events(s, 'honey')).toEqual([{ e: 'honey', by: 'A', from: 'B', animal: a }]);
  });

  it('nothing if nobody holds more (p. 11)', () => {
    const s0 = bare();
    const a = animal(s0, 'A');
    animal(s0, 'A');
    const p = plant(s0, 'grass', { traits: ['honey'] });
    hand(s0, 'A', ['running']);
    hand(s0, 'B', ['running']);
    const s = run(s0, { t: 'takePlantFood', by: 'A', animal: a, plant: p });
    expect(s.players[0].hand).toHaveLength(1);
    expect(s.pending).toBeNull();
  });

  it('several fuller hands: the eater chooses', () => {
    const s0 = bare(3);
    const a = animal(s0, 'A');
    animal(s0, 'A');
    const p = plant(s0, 'grass', { traits: ['honey'] });
    hand(s0, 'B', ['running']);
    hand(s0, 'C', ['running']);
    let s = run(s0, { t: 'takePlantFood', by: 'A', animal: a, plant: p });
    expect(s.pending).toMatchObject({ kind: 'honey', who: 'A', options: ['B', 'C'] });
    s = apply(s, { t: 'honeyFrom', by: 'A', from: 'C' });
    expect(s.players.map((x) => x.hand.length)).toEqual([1, 1, 0]);
  });

  it('the event never names the card', () => {
    const s0 = bare();
    const a = animal(s0, 'A');
    animal(s0, 'A');
    const p = plant(s0, 'grass', { traits: ['honey'] });
    const [c] = hand(s0, 'B', ['running']);
    const s = run(s0, { t: 'takePlantFood', by: 'A', animal: a, plant: p });
    expect(JSON.stringify(events(s, 'honey'))).not.toContain(String(c));
    expect(viewFor(s, 'B').cards[c]).toBeUndefined();
    expect(viewFor(s, 'A').cards[c]).toBe('running');
  });
});

describe('plants: Officinalis', () => {
  it('fed with one token, traits off till the end of the feeding phase (p. 11, ruling 5)', () => {
    const s0 = bare();
    const a = animal(s0, 'A', ['big', 'carnivorous', 'tailLoss']);
    const b = animal(s0, 'A');
    const p = plant(s0, 'fruits', { traits: ['officinalis'], food: 3 });
    let s = run(s0, { t: 'takePlantFood', by: 'A', animal: a, plant: p });
    expect(isFed(s.animals[a])).toBe(true);
    expect(s.animals[a].drugged).toBe(true);
    expect(need(s.animals[a])).toBe(1);
    expect(can(s, 'A', { t: 'attack', predator: a })).toBe(false);
    s = endFeeding(run(s, { t: 'takePlantFood', by: 'A', animal: b, plant: p }));
    expect(s.turn).toBe(2);
    expect(s.animals[a]).toBeDefined();
    // both are gone in the next turn, the traits are back
    expect(s.animals[a].drugged).toBeUndefined();
    expect(s.animals[a].dosed).toBeUndefined();
    expect(need(s.animals[a])).toBe(3);
  });

  it('the traits come back before the extinction, and it still counts as fed through it (ruling 5)', () => {
    const s0 = bare();
    const a = animal(s0, 'A', ['big']);
    const p = plant(s0, 'grass', { traits: ['officinalis'] });
    // nothing more to do for anybody: the phase ends by itself
    const s = run(s0, { t: 'takePlantFood', by: 'A', animal: a, plant: p });
    expect(s.turn).toBe(2);
    // the card asks for 2, one token lay on it: only `dosed` kept it alive
    expect(s.animals[a]).toBeDefined();
    expect(events(s, 'died')).toHaveLength(0);
    expect(s.log.findIndex((e) => e.e === 'phase' && e.phase === 'extinction')).toBeGreaterThan(s.log.findIndex((e) => e.e === 'drugged'));
  });

  it('r-Strategy is back for the deal (rule 5)', () => {
    const s0 = bare();
    s0.sets = ['base', 'gift', 'plants'];
    const a = animal(s0, 'A', ['rStrategy']);
    const p = plant(s0, 'grass', { traits: ['officinalis'] });
    const s = endFeeding(run(s0, { t: 'takePlantFood', by: 'A', animal: a, plant: p }));
    // the r-strategist brings no card; the one card is the deal's +1
    expect(s.players[0].hand).toHaveLength(1);
  });

  it('a fed animal with empty fat turns the token yellow, then the fat is off but keeps it (p. 11)', () => {
    const s0 = bare();
    const a = animal(s0, 'A', ['fatTissue']);
    s0.animals[a].food = 1;
    animal(s0, 'A');
    const p = plant(s0, 'grass', { traits: ['officinalis'] });
    const s = run(s0, { t: 'takePlantFood', by: 'A', animal: a, plant: p });
    expect(s.animals[a].traits[0].fat).toBe(true);
    expect(s.animals[a].drugged).toBe(true);
    expect(can(s, 'A', { t: 'useFat', animal: a })).toBe(false);
  });

  it('pair traits stay silent (rule 39)', () => {
    const s0 = bare();
    const a = animal(s0, 'A');
    const b = animal(s0, 'A');
    link(s0, 'cooperation', a, b);
    const p = plant(s0, 'grass', { traits: ['officinalis'] });
    const s = run(s0, { t: 'takePlantFood', by: 'A', animal: a, plant: p });
    expect(s.animals[b].food).toBe(0);
  });

  it('the shelter still works on a drugged animal (p. 11)', () => {
    const s = bare();
    const a = animal(s, 'A', ['carnivorous']);
    const t = animal(s, 'B');
    s.animals[t].drugged = true;
    s.animals[t].cover = true;
    expect(can(s, 'A', { t: 'attack', predator: a, target: t })).toBe(false);
  });

  it('a drugged animal has no defences', () => {
    const s = bare();
    const a = animal(s, 'A', ['carnivorous']);
    const t = animal(s, 'B', ['big']);
    expect(can(s, 'A', { t: 'attack', predator: a, target: t })).toBe(false);
    s.animals[t].drugged = true;
    expect(can(s, 'A', { t: 'attack', predator: a, target: t })).toBe(true);
  });

  it('Stinging cells are untouched: paralysis still lasts through the extinction', () => {
    const s = bare();
    const a = animal(s, 'A', ['big']);
    s.animals[a].paralysed = true;
    expect(need(s.animals[a])).toBe(1);
    expect(s.animals[a].drugged).toBeUndefined();
  });
});

describe('plants: Parasitic plant', () => {
  const dev = () => {
    const s = withPlants(table(2));
    s.phase = 'development';
    return s;
  };

  it('grows by its host as a plant of its own (p. 12-13)', () => {
    const s0 = dev();
    const h = plant(s0, 'grass');
    const [c] = hand(s0, 'A', ['parasitic']);
    hand(s0, 'B', ['running']);
    const s = run(s0, { t: 'playPlantTrait', by: 'A', cid: c, plant: h });
    expect(s.plants!.table).toHaveLength(2);
    expect(s.plants!.table[1]).toMatchObject({ kind: 'parasitic', cid: c, host: h, food: 0 });
    expect(events(s, 'plantPlayed')).toHaveLength(1);
  });

  it('has no animal side: it plays as an animal or on a plant, not as a trait', () => {
    const s = dev();
    plant(s, 'grass');
    const a = animal(s, 'A');
    const [c] = hand(s, 'A', ['parasitic']);
    expect(can(s, 'A', { t: 'playAnimal', cid: c })).toBe(true);
    expect(can(s, 'A', { t: 'playTrait', cid: c, target: a })).toBe(false);
  });

  it('a Parasite on a Parasite, and traits on it (p. 12)', () => {
    const s0 = dev();
    const h = plant(s0, 'grass');
    const q = plant(s0, 'parasitic', { host: h });
    const [c, d] = hand(s0, 'A', ['parasitic', 'honey+big']);
    expect(can(s0, 'A', { t: 'playPlantTrait', cid: c, plant: q })).toBe(true);
    expect(can(s0, 'A', { t: 'playPlantTrait', cid: d, plant: q })).toBe(true);
  });

  it('a player moves a token from the host, never the last one (p. 13)', () => {
    const s0 = bare();
    animal(s0, 'A');
    const b = animal(s0, 'B');
    const h = plant(s0, 'grass', { food: 2, traits: ['rootVegetable'] });
    const q = plant(s0, 'parasitic', { host: h });
    s0.animals[b].food = 1;
    expect(can(s0, 'A', { t: 'parasiteFeed', plant: q })).toBe(true);
    const s = run(s0, { t: 'parasiteFeed', by: 'A', plant: q });
    expect(plantOf(s, q)!.food).toBe(1);
    expect(plantOf(s, h)!.food).toBe(1);
    expect(can(s, s.players[s.current].id, { t: 'parasiteFeed', plant: q })).toBe(false);
  });

  it('no more than 6 tokens on it (the card, p. 12)', () => {
    const s = bare();
    const h = plant(s, 'grass', { food: 5 });
    const q = plant(s, 'parasitic', { host: h, food: 6 });
    expect(can(s, 'A', { t: 'parasiteFeed', plant: q })).toBe(false);
  });

  it('animals eat from it like from any plant', () => {
    const s = bare();
    const a = animal(s, 'A');
    const h = plant(s, 'grass', { food: 0 });
    const q = plant(s, 'parasitic', { host: h, food: 1 });
    expect(can(s, 'A', { t: 'takePlantFood', animal: a, plant: q })).toBe(true);
  });

  it('a predator cannot, there is no apple (rule 33)', () => {
    const s = bare();
    const a = animal(s, 'A', ['carnivorous']);
    const h = plant(s, 'grass', { food: 0 });
    const q = plant(s, 'parasitic', { host: h, food: 1 });
    expect(can(s, 'A', { t: 'takePlantFood', animal: a, plant: q })).toBe(false);
  });

  it('lives without food and does not grow (p. 13)', () => {
    const s0 = bare();
    const h = plant(s0, 'grass', { food: 1 });
    const q = plant(s0, 'parasitic', { host: h, food: 0 });
    const s = endFeeding(s0);
    expect(plantOf(s, q)!.food).toBe(0);
  });

  it('dies with its host, and so does a Parasite on it (p. 13)', () => {
    const s0 = bare();
    const h = plant(s0, 'grass', { food: 0 });
    const q = plant(s0, 'parasitic', { host: h, food: 3 });
    const r = plant(s0, 'parasitic', { host: q, food: 1 });
    const s = endFeeding(s0);
    expect(plantOf(s, h)).toBeUndefined();
    expect(plantOf(s, q)).toBeUndefined();
    expect(plantOf(s, r)).toBeUndefined();
    // its cards leave the game, in nobody's discard
    expect(s.plants!.trash).toHaveLength(2);
    expect(s.players.every((p) => p.discard.length === 0)).toBe(true);
  });

  it('does not count for the maximum, the Liana counts it (p. 8, 13)', () => {
    const s0 = bare();
    for (let i = 0; i < 5; i++) plant(s0, 'grass', { food: 2 });
    plant(s0, 'parasitic', { host: 1 });
    const l = plant(s0, 'liana', { food: 0 });
    s0.plants!.table.find((p) => p.id === l)!.food = 1;
    s0.plants!.deck = ['perennial'];
    const s = endFeeding(s0);
    // 6 plants with the Liana, the maximum for two: nothing new; 5 + the Parasite feed the Liana up to 6
    expect(s.plants!.table.filter((p) => p.kind === 'perennial')).toHaveLength(0);
    expect(plantOf(s, l)!.food).toBe(6);
    const s1 = bare();
    for (let i = 0; i < 5; i++) plant(s1, 'grass', { food: 2 });
    plant(s1, 'parasitic', { host: 1 });
    s1.plants!.deck = ['perennial'];
    expect(endFeeding(s1).plants!.table.filter((p) => p.kind === 'perennial')).toHaveLength(1);
  });
});

describe('plants: Mycorrhiza', () => {
  it('joins any two plants, once (rule 35)', () => {
    const s = withPlants(table(2));
    s.phase = 'development';
    const a = plant(s, 'grass');
    const b = plant(s, 'grass');
    const c = plant(s, 'grass');
    const [m] = hand(s, 'A', ['mycorrhiza+swimming']);
    expect(can(s, 'A', { t: 'playPlantTrait', cid: m, plant: a, plant2: c })).toBe(true);
    expect(can(s, 'A', { t: 'playPlantTrait', cid: m, plant: a, plant2: undefined })).toBe(false);
    myco(s, a, b);
    expect(can(s, 'A', { t: 'playPlantTrait', cid: m, plant: a, plant2: b })).toBe(false);
    expect(can(s, 'A', { t: 'playPlantTrait', cid: m, plant: b, plant2: c })).toBe(true);
  });

  it('saves the empty plant, which gets a token at the end of growth (p. 11)', () => {
    const s0 = bare();
    const a = plant(s0, 'perennial', { food: 0 });
    const b = plant(s0, 'perennial', { food: 1 });
    myco(s0, a, b);
    const s = endFeeding(s0);
    expect(plantOf(s, a)!.food).toBe(1);
    expect(plantOf(s, b)!.food).toBe(2);
  });

  it('both empty: both die, the card leaves the game (p. 11)', () => {
    const s0 = bare();
    const a = plant(s0, 'perennial', { food: 0 });
    const b = plant(s0, 'perennial', { food: 0 });
    myco(s0, a, b);
    s0.plants!.deck = ['grass'];
    const s = endFeeding(s0);
    expect(plantOf(s, a)).toBeUndefined();
    expect(plantOf(s, b)).toBeUndefined();
    expect(s.plants!.links).toHaveLength(0);
    expect(s.plants!.trash).toHaveLength(1);
  });

  it('an empty Ephemeral lives but saves no partner (p. 11)', () => {
    const s0 = bare();
    const a = plant(s0, 'ephemeral', { food: 0 });
    const b = plant(s0, 'perennial', { food: 0 });
    myco(s0, a, b);
    s0.plants!.deck = ['grass'];
    const s = endFeeding(s0);
    expect(plantOf(s, a)!.food).toBe(1);
    expect(plantOf(s, b)).toBeUndefined();
  });

  it('a chain lives if any plant of it has food (p. 12)', () => {
    const s0 = bare();
    const a = plant(s0, 'perennial', { food: 0 });
    const b = plant(s0, 'perennial', { food: 0 });
    const c = plant(s0, 'perennial', { food: 1 });
    myco(s0, a, b);
    myco(s0, b, c);
    const s = endFeeding(s0);
    expect(plantOf(s, a)!.food).toBe(1);
    expect(plantOf(s, b)!.food).toBe(1);
  });

  it('a rescued Ephemeral gets one token only (p. 12)', () => {
    const s0 = bare();
    const a = plant(s0, 'ephemeral', { food: 0 });
    const b = plant(s0, 'perennial', { food: 1 });
    myco(s0, a, b);
    expect(plantOf(endFeeding(s0), a)!.food).toBe(1);
  });

  it('when one plant dies the card goes, the other plant stays', () => {
    const s0 = bare();
    const a = plant(s0, 'carnivorous', { food: 1 });
    const b = plant(s0, 'perennial', { food: 1 });
    s0.plants!.table.find((p) => p.id === a)!.poisoned = true;
    myco(s0, a, b);
    const s = endFeeding(s0);
    expect(plantOf(s, a)).toBeUndefined();
    expect(plantOf(s, b)).toBeDefined();
    expect(s.plants!.links).toHaveLength(0);
  });
});

describe('plants: pair traits and grazing', () => {
  it('Communication: the partner takes another token of the same plant, if it may (p. 13)', () => {
    const s0 = bare();
    const a = animal(s0, 'A', ['burrowing']);
    const b = animal(s0, 'A');
    animal(s0, 'A');
    link(s0, 'communication', a, b);
    const root = plant(s0, 'grass', { traits: ['rootVegetable'] });
    plant(s0, 'grass');
    const s = run(s0, { t: 'takePlantFood', by: 'A', animal: a, plant: root });
    expect(s.animals[b].food).toBe(0);
    expect(plantOf(s, root)!.food).toBe(1);

    const s1 = bare();
    const x = animal(s1, 'A');
    const y = animal(s1, 'A');
    animal(s1, 'A');
    link(s1, 'communication', x, y);
    const p = plant(s1, 'perennial');
    const s2 = run(s1, { t: 'takePlantFood', by: 'A', animal: x, plant: p });
    expect(s2.animals[y].food).toBe(1);
    expect(plantOf(s2, p)!.food).toBe(1);
  });

  it('Grazing: after eating from a plant, destroy another token there (p. 14)', () => {
    const s0 = bare();
    const a = animal(s0, 'A', ['grazing', 'big']);
    animal(s0, 'A');
    const p = plant(s0, 'perennial', { food: 3 });
    expect(can(s0, 'A', { t: 'graze', animal: a })).toBe(false);
    let s = run(s0, { t: 'takePlantFood', by: 'A', animal: a, plant: p });
    expect(can(s, 'A', { t: 'graze', animal: a, plant: p })).toBe(true);
    s = run(s, { t: 'graze', by: 'A', animal: a, plant: p });
    expect(plantOf(s, p)!.food).toBe(1);
    expect(can(s, 'A', { t: 'graze', animal: a })).toBe(false);
  });

  it('every action listed is legal to apply (smoke)', () => {
    const s0 = bare();
    const a = animal(s0, 'A');
    plant(s0, 'succulent');
    for (const i of legalActions(s0, 'A')) expect(() => apply(s0, i)).not.toThrow();
    expect(a).toBeDefined();
  });
});
