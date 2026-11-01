import { describe, expect, it } from 'vitest';
import { CARD_DEFS, DECK_PLANTS, PLANTS, PLANT_DECK, PLANT_TABLE, PLANT_TRAITS, buildDeck, deckForGame } from '../src';

describe('plants: content', () => {
  it('the lizard deck has 36 cards, as the rules count them (12 + 24, p. 15)', () => {
    expect(buildDeck(DECK_PLANTS)).toHaveLength(36);
  });

  it('five cards are as drawn in illustration 6 of the rules', () => {
    expect(CARD_DEFS['aquatic+burrowing']).toMatchObject({ plant: 'aquatic', traits: ['burrowing'] });
    expect(CARD_DEFS['honey+big']).toMatchObject({ plant: 'honey', traits: ['big'] });
    expect(CARD_DEFS['rootVegetable+fatTissue']).toMatchObject({ plant: 'rootVegetable', traits: ['fatTissue'] });
    expect(CARD_DEFS['officinalis+carnivorous']).toMatchObject({ plant: 'officinalis', traits: ['carnivorous'] });
    expect(CARD_DEFS['parasitic']).toMatchObject({ plant: 'parasitic', traits: [] });
  });

  it('the plant deck: nine kinds, 36 cards', () => {
    expect(PLANT_DECK).toHaveLength(9);
    expect(PLANT_DECK.reduce((x, [n]) => x + n, 0)).toBe(36);
  });

  it('plants read as printed on their cards', () => {
    expect(PLANTS.perennial).toMatchObject({ start: 3, max: 5, fruit: false, covers: 0, growth: [[1, 2], [2, 3], [3, 5]] });
    expect(PLANTS.grass).toMatchObject({ start: 2, max: 5, fruit: false, covers: 0, growth: [[1, 2], [2, 3], [3, 5]] });
    expect(PLANTS.succulent).toMatchObject({ start: 3, max: 4, fruit: true, covers: 1, growth: [[1, 2], [2, 3], [3, 4]] });
    expect(PLANTS.legume).toMatchObject({ start: 2, max: 5, fruit: false, growth: [[1, 3], [2, 4], [3, 5]] });
    expect(PLANTS.fruits).toMatchObject({ start: 2, max: 5, fruit: true, growth: [[1, 5], [2, 4], [3, 3]] });
    expect(PLANTS.ephemeral).toMatchObject({ start: 2, max: 3, fruit: false, growth: [[1, 2], [2, 3]] });
    expect(PLANTS.fungi).toMatchObject({ start: 1, max: 4, fruit: true });
    expect(PLANTS.carnivorous).toMatchObject({ start: 2, max: 6, fruit: true });
    expect(PLANTS.parasitic).toMatchObject({ start: 0, max: 6, fruit: false });
    expect(PLANTS.fungi.growth).toBeUndefined();
  });

  it('Tree gives one shelter, Spiky three', () => {
    expect(PLANT_TRAITS.tree.covers).toBe(1);
    expect(PLANT_TRAITS.spiky.covers).toBe(3);
    expect(PLANT_TRAITS.aquatic.covers).toBe(0);
  });

  it('the table of p. 3', () => {
    expect(PLANT_TABLE).toEqual({
      2: { start: 3, add: 1, max: 6 },
      3: { start: 4, add: 2, max: 8 },
      4: { start: 5, add: 3, max: 10 },
      5: { start: 6, add: 3, max: 12 },
      6: { start: 7, add: 3, max: 14 },
      7: { start: 8, add: 4, max: 16 },
      8: { start: 9, add: 4, max: 18 },
    });
  });

  it('the short game halves the lizard deck like any other part', () => {
    expect(buildDeck(deckForGame(['plants'], { short: true }))).toHaveLength(18);
  });
});
