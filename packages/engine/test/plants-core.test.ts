import { describe, expect, it } from 'vitest';
import { PLANTS, PLANTS_HAND, PLANTS_HAND_WITH_CONTINENTS, PLANT_TABLE, apply, cardCount, createGame, viewFor } from '../src';
import { P, animal, can, endFeeding, events, feedingPlants, plant, plantOf, plantsGame, run, table, withPlants } from './harness';

describe('plants: setup', () => {
  it('deals 8 cards and lays out plants by the table (p. 2-3)', () => {
    const s = plantsGame(3);
    expect(PLANTS_HAND).toBe(8);
    expect(s.players.every((p) => p.hand.length === 8)).toBe(true);
    expect(s.plants!.table).toHaveLength(PLANT_TABLE[3].start);
    expect(s.plants!.deck).toHaveLength(36 - 4);
    for (const p of s.plants!.table) {
      expect(p.food).toBe(PLANTS[p.kind].start);
      expect(p.covers).toBe(PLANTS[p.kind].covers);
    }
  });

  it('the hand with the Continents is the named constant', () => {
    expect(plantsGame(3, 'continents').players[0].hand).toHaveLength(PLANTS_HAND_WITH_CONTINENTS);
  });

  it('with the Continents plants go Gondwana, Laurasia, Gondwana… and none to the Ocean (p. 14)', () => {
    expect(plantsGame(4, 'continents').plants!.table.map((p) => p.loc)).toEqual(['gondwana', 'laurasia', 'gondwana', 'laurasia', 'gondwana']);
  });

  it('nobody sees the plant deck', () => {
    const v = viewFor(plantsGame(3), 'A');
    expect(v.plants!.deckCount).toBe(32);
    expect((v.plants as unknown as { deck?: unknown }).deck).toBeUndefined();
  });

  it('leaves a game without plants without any trace of them', () => {
    const s = createGame({ seed: 7, players: P.slice(0, 3).map((id) => ({ id, name: id })) });
    expect(s.plants).toBeUndefined();
    expect(s.players[0].hand).toHaveLength(6);
    expect(viewFor(s, 'A').plants).toBeUndefined();
  });

  it('counts its cards', () => {
    expect(cardCount(plantsGame(4))).toBe(84 + 36);
  });
});

describe('plants: feeding', () => {
  it('no dice: the food phase is skipped (p. 4)', () => {
    let s = plantsGame(2);
    s = apply(s, { t: 'pass', by: s.players[s.current].id });
    s = apply(s, { t: 'pass', by: s.players[s.current].id });
    // no animals: the feeding and the growth pass at once
    expect(s.turn).toBe(2);
    expect(events(s, 'foodRolled')).toHaveLength(0);
    expect(events(s, 'phase').map((e) => (e as { phase: string }).phase)).not.toContain('food');
    expect(s.feeding.food).toBe(0);
  });

  it('an animal takes a red token from a plant', () => {
    const s0 = feedingPlants(withPlants(table(2)));
    const a = animal(s0, 'A');
    animal(s0, 'A'); // still hungry: the phase goes on
    const p = plant(s0, 'perennial');
    const s = run(s0, { t: 'takePlantFood', by: 'A', animal: a, plant: p });
    expect(s.animals[a].food).toBe(1);
    expect(plantOf(s, p)!.food).toBe(2);
    expect(can(s, 'A', { t: 'takePlantFood', animal: a })).toBe(false);
  });

  it('nothing can be taken from an empty plant', () => {
    const s = feedingPlants(withPlants(table(2)));
    const a = animal(s, 'A');
    plant(s, 'perennial', { food: 0 });
    expect(can(s, 'A', { t: 'takePlantFood', animal: a })).toBe(false);
  });

  it('a predator eats only from a plant with an apple (p. 5)', () => {
    const s = feedingPlants(withPlants(table(2)));
    const c = animal(s, 'A', ['carnivorous']);
    const x = animal(s, 'A');
    const no = plant(s, 'perennial');
    const yes = plant(s, 'succulent');
    expect(can(s, 'A', { t: 'takePlantFood', animal: c, plant: no })).toBe(false);
    expect(can(s, 'A', { t: 'takePlantFood', animal: c, plant: yes })).toBe(true);
    expect(can(s, 'A', { t: 'takePlantFood', animal: x, plant: no })).toBe(true);
  });

  it('a hungry animal that can eat must: no ending the sub-turn', () => {
    const s = feedingPlants(withPlants(table(2)));
    animal(s, 'A');
    plant(s, 'perennial');
    expect(can(s, 'A', { t: 'endTurn' })).toBe(false);
  });

  it('nothing to eat: the phase ends and food stays on the plants', () => {
    const s0 = feedingPlants(withPlants(table(2)));
    const a = animal(s0, 'A');
    const p = plant(s0, 'grass', { food: 3 });
    let s = run(s0, { t: 'takePlantFood', by: 'A', animal: a, plant: p });
    s = endFeeding(s);
    expect(s.animals[a]).toBeDefined();
    // 2 tokens left, the Grass grows 2 → 3
    expect(plantOf(s, p)!.food).toBe(3);
  });
});

describe('plants: extinction and growth', () => {
  /** A table where nobody has to eat, to reach the growth at once. */
  const bare = () => feedingPlants(withPlants(table(2)));

  it('a plant without food dies, the others grow by their cards (p. 5, 7)', () => {
    const s0 = bare();
    const dead = plant(s0, 'perennial', { food: 0 });
    const a = plant(s0, 'perennial', { food: 2 });
    const b = plant(s0, 'fruits', { food: 1 });
    const c = plant(s0, 'fruits', { food: 4 });
    const d = plant(s0, 'legume', { food: 1 });
    const e = plant(s0, 'succulent', { food: 3 });
    s0.plants!.deck = ['grass'];
    const s = endFeeding(s0);
    expect(plantOf(s, dead)).toBeUndefined();
    expect(s.plants!.discard).toEqual(['perennial']);
    expect(plantOf(s, a)!.food).toBe(3);
    expect(plantOf(s, b)!.food).toBe(5);
    expect(plantOf(s, c)!.food).toBe(3);
    expect(plantOf(s, d)!.food).toBe(3);
    expect(plantOf(s, e)!.food).toBe(4);
    expect(events(s, 'phase').map((x) => (x as { phase: string }).phase)).toContain('growth');
  });

  it('new plants come up to the maximum of the table (p. 8)', () => {
    const s0 = bare();
    for (let i = 0; i < 5; i++) plant(s0, 'perennial', { food: 1 });
    s0.plants!.deck = ['grass', 'succulent'];
    const s = endFeeding(s0);
    expect(s.plants!.table).toHaveLength(6);
    expect(s.plants!.table[5]).toMatchObject({ kind: 'grass', food: 2 });
    const s1 = bare();
    for (let i = 0; i < 6; i++) plant(s1, 'perennial', { food: 1 });
    s1.plants!.deck = ['grass'];
    expect(endFeeding(s1).plants!.table).toHaveLength(6);
  });

  it('shelters come back to what the cards show (p. 7)', () => {
    const s0 = bare();
    const p = plant(s0, 'succulent', { food: 1, covers: 0, traits: ['spiky'] });
    expect(plantOf(endFeeding(s0), p)!.covers).toBe(4);
  });

  it('the Ephemeral survives empty and gets one token at the end of growth (p. 10)', () => {
    const s0 = bare();
    const p = plant(s0, 'ephemeral', { food: 0 });
    expect(plantOf(endFeeding(s0), p)!.food).toBe(1);
  });

  it('the Ephemeral grows by its card', () => {
    const s0 = bare();
    const a = plant(s0, 'ephemeral', { food: 1 });
    const b = plant(s0, 'ephemeral', { food: 3 });
    const s = endFeeding(s0);
    expect(plantOf(s, a)!.food).toBe(2);
    expect(plantOf(s, b)!.food).toBe(3);
  });

  it('the Liana gets a token per plant that is no Liana, up to its maximum (p. 8)', () => {
    const s0 = bare();
    const l = plant(s0, 'liana', { food: 1 });
    const l2 = plant(s0, 'liana', { food: 5 });
    plant(s0, 'perennial', { food: 1 });
    plant(s0, 'perennial', { food: 1 });
    const s = endFeeding(s0);
    expect(plantOf(s, l)!.food).toBe(3);
    expect(plantOf(s, l2)!.food).toBe(6);
  });

  it('the Fungus does not grow but gets a token per dead animal, up to 4 (p. 8)', () => {
    const s0 = bare();
    for (let i = 0; i < 2; i++) animal(s0, 'A');
    // nobody can reach this food: only burrowers eat a Root vegetable
    const f = plant(s0, 'fungi', { food: 3, traits: ['rootVegetable'] });
    const g = plant(s0, 'fungi', { food: 0 });
    const s = endFeeding(s0);
    expect(Object.keys(s.animals)).toHaveLength(0);
    expect(plantOf(s, f)!.food).toBe(4);
    // the animals die before plants do: their tokens save it
    expect(plantOf(s, g)!.food).toBe(2);
  });

  it('red and blue go, the shelter goes, plants stay (p. 5)', () => {
    const s0 = bare();
    const a = animal(s0, 'A');
    s0.animals[a].food = 1;
    s0.animals[a].cover = true;
    const s = endFeeding(s0);
    expect(s.animals[a].food).toBe(0);
    expect(s.animals[a].cover).toBeUndefined();
  });

  it('an empty plant deck is reshuffled from the discard', () => {
    const s0 = bare();
    plant(s0, 'perennial', { food: 1 });
    plant(s0, 'perennial', { food: 0 });
    s0.plants!.deck = [];
    const s = endFeeding(s0);
    expect(s.plants!.table.map((p) => p.kind)).toEqual(['perennial', 'perennial']);
    expect(s.plants!.discard).toEqual([]);
  });

  it('no plants left to add: no trouble', () => {
    const s0 = bare();
    plant(s0, 'perennial', { food: 1 });
    expect(endFeeding(s0).plants!.table).toHaveLength(1);
  });

  it('no growth after the last turn', () => {
    const s0 = bare();
    const p = plant(s0, 'perennial', { food: 1 });
    s0.lastTurn = true;
    const s = endFeeding(s0);
    expect(s.phase).toBe('gameOver');
    expect(plantOf(s, p)!.food).toBe(1);
  });
});
