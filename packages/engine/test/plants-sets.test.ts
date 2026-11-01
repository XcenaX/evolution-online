import { describe, expect, it } from 'vitest';
import { CONTINENTS_FOOD, apply, createGame, type GameState } from '../src';
import { P, animal, endFeeding, events, feedingPlants, hand, plant, plantOf, plantsGame, run, table, withPlants } from './harness';

/** The feeding phase of a real start: everybody passes. */
const passAll = (s: GameState) => {
  for (let i = 0; i < s.players.length; i++) s = apply(s, { t: 'pass', by: s.players[s.current].id });
  return s;
};

describe('plants with the other parts', () => {
  it('Neoplasm ticks in the moment of the skipped food phase (rule 23)', () => {
    let s = withPlants(table(2));
    s.phase = 'development';
    s.current = 0;
    const a = animal(s, 'A', ['neoplasm', 'running']);
    animal(s, 'A');
    plant(s, 'perennial');
    hand(s, 'A', ['running']);
    hand(s, 'B', ['running']);
    s = run(s, { t: 'pass', by: 'A' }, { t: 'pass', by: 'B' });
    expect(events(s, 'neoplasm')).toHaveLength(1);
    // with nothing above it the animal dies at once
    expect(s.animals[a]).toBeUndefined();
  });

  it('a Fungus hears of a death by Neoplasm too', () => {
    let s = withPlants(table(2));
    s.phase = 'development';
    s.current = 0;
    animal(s, 'A', ['neoplasm', 'running']);
    animal(s, 'A');
    plant(s, 'perennial');
    const f = plant(s, 'fungi', { food: 1, traits: ['rootVegetable'] });
    hand(s, 'A', ['running']);
    hand(s, 'B', ['running']);
    s = run(s, { t: 'pass', by: 'A' }, { t: 'pass', by: 'B' });
    expect(plantOf(s, f)!.food).toBe(2);
  });

  it('the Ocean keeps its bank by the table, the continents have none (p. 14)', () => {
    const start = plantsGame(3, 'continents');
    // a swimmer stays in the feeding phase with the bank in front of it
    start.animals[901] = { id: 901, owner: start.players[0].id, traits: [], food: 0, blue: 0, hibernating: false, hibernatedLastTurn: false, carnivoreUsed: false, piracyUsed: false, mimicryUsed: false, poisoned: false, grazingUsed: false, loc: 'ocean' };
    start.players[0].animals.push(901);
    start.cards[901] = 'running';
    const s = passAll(start);
    expect(s.phase).toBe('feeding');
    expect(s.feeding.banks).toEqual({ laurasia: 0, gondwana: 0, ocean: CONTINENTS_FOOD[3].ocean });
    expect(s.feeding.dice).toEqual([]);
    expect(s.feeding.food).toBe(CONTINENTS_FOOD[3].ocean);
  });

  it('an Aedificator in the Ocean adds to its bank as ever, on a continent it does not (rule 24)', () => {
    const start = plantsGame(3, 'continents');
    const mk = (id: number, loc: 'ocean' | 'laurasia') => {
      start.animals[id] = { id, owner: start.players[0].id, traits: [{ cid: id + 100, trait: 'aedificator' }], food: 0, blue: 0, hibernating: false, hibernatedLastTurn: false, carnivoreUsed: false, piracyUsed: false, mimicryUsed: false, poisoned: false, grazingUsed: false, loc };
      start.players[0].animals.push(id);
    };
    mk(901, 'ocean');
    mk(902, 'laurasia');
    const s = passAll(start);
    expect(s.feeding.banks!.ocean).toBe(CONTINENTS_FOOD[3].ocean + 2);
    expect(s.feeding.banks!.laurasia).toBe(0);
  });

  it('a player left with nothing draws 6 (rule 10)', () => {
    const s0 = feedingPlants(withPlants(table(2)));
    plant(s0, 'perennial', { food: 1 });
    const s = endFeeding(s0);
    expect(s.players.map((p) => p.hand.length)).toEqual([6, 6]);
  });

  it('the short game halves the lizard deck, not the plant deck (rule 19)', () => {
    const s = createGame({ seed: 3, players: P.slice(0, 2).map((id) => ({ id, name: id })), sets: ['base', 'plants'], short: true });
    expect(Object.keys(s.cards)).toHaveLength(42 + 18);
    expect(s.plants!.deck.length + s.plants!.table.length).toBe(36);
    expect(s.players[0].hand).toHaveLength(8);
  });

  it('gambler keeps working: Time to Fly joins the plants', () => {
    const s = createGame({ seed: 3, players: P.slice(0, 2).map((id) => ({ id, name: id })), sets: ['base', 'plants'], gambler: true });
    expect(s.sets).toEqual(['base', 'plants', 'fly']);
    expect(s.plants).toBeDefined();
  });

  it('plant cards are replayed from the seed', () => {
    const mk = () => createGame({ seed: 11, players: P.slice(0, 3).map((id) => ({ id, name: id })), sets: ['base', 'plants'] });
    expect(mk().plants).toEqual(mk().plants);
  });

  it('a chosen plant deck, for tests', () => {
    const s = createGame({ seed: 3, players: P.slice(0, 2).map((id) => ({ id, name: id })), sets: ['base', 'plants'], plantDeck: ['fruits', 'fungi', 'liana', 'grass'] });
    expect(s.plants!.table.map((p) => p.kind)).toEqual(['fruits', 'fungi', 'liana']);
    expect(s.plants!.deck).toEqual(['grass']);
  });
});
