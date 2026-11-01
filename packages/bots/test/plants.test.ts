// The bots play games with the Plants to the end, and in doing so reach every mechanic of the expansion.
import { describe, expect, it } from 'vitest';
import { apply, createGame, type CardSet, type GameEvent, type Intent } from '@evo/engine';
import { actor, BOTS, type BotKind } from '../src/bots';
import { botRand, playGame, plantProblem } from '../src/runner';

const SETS: CardSet[][] = [
  ['base', 'plants'],
  ['base', 'gift', 'plants'],
  ['base', 'fly', 'plants'],
  ['base', 'continents', 'plants'],
  ['base', 'gift', 'fly', 'continents', 'plants'],
];

const lineup = (g: number, n: number): BotKind[] => Array.from({ length: n }, (_, i) => ((i + g) % 2 ? 'random' : 'heuristic'));

describe('bots with plants', () => {
  it.each(SETS.map((sets) => [sets.join('+'), sets] as const))('finish %s with nothing broken', (_k, sets) => {
    for (let g = 0; g < 3; g++) {
      const run = playGame(50 + g, lineup(g, 2 + (g * 2) % 5), { check: true, sets });
      expect(run.error).toBeUndefined();
      expect(run.state.phase).toBe('gameOver');
    }
  }, 120000);

  it('finish short and gambler games', () => {
    for (const mode of [{ short: true }, { gambler: true }, { short: true, gambler: true }]) {
      const run = playGame(7, lineup(0, 3), { check: true, sets: ['base', 'plants'], ...mode });
      expect(run.error).toBeUndefined();
    }
  }, 120000);

  it('reach all that the plants do', () => {
    const seen = new Set<string>();
    const note = (e: GameEvent) => {
      seen.add(e.e);
      if (e.e === 'plantAttack') seen.add(e.counter ? 'plantAttack:counter' : 'plantAttack:direct');
      if (e.e === 'plantFood') seen.add(`plantFood:${e.via}`);
      if (e.e === 'plantDied') seen.add(`plantDied:${e.reason}`);
      if (e.e === 'plantPlayed') seen.add(e.parasite !== undefined ? 'plantPlayed:parasite' : `plantPlayed:${e.trait}`);
      if (e.e === 'anglerPlant') seen.add(`anglerPlant:${e.ok}`);
    };
    const intents = new Set<Intent['t']>();
    for (let g = 0; g < 30; g++) {
      const sets = SETS[g % SETS.length];
      const kinds = lineup(g, 2 + g % 4);
      const players = kinds.map((k, i) => ({ id: `p${i + 1}`, name: k, isBot: true }));
      let s = createGame({ seed: 900 + g, players, sets });
      const rand = botRand(g + 1);
      for (let who = actor(s); who; who = actor(s)) {
        const i = BOTS[kinds[s.players.findIndex((p) => p.id === who)]].choose(s, who, rand);
        intents.add(i.t);
        s = apply(s, i);
        expect(plantProblem(s)).toBeNull();
      }
      s.log.forEach(note);
    }
    const events = ['plantAttack:direct', 'plantAttack:counter', 'plantFood:fungi', 'plantFood:meal', 'plantFood:rescue', 'plantDied:food', 'plantDied:host', 'plantPlayed:parasite', 'plantPlayed:mycorrhiza', 'plantPlayed:honey', 'plantPlayed:officinalis', 'plantPlayed:proteinRich', 'plantPlayed:spiky', 'plantPlayed:tree', 'plantPlayed:aquatic', 'plantPlayed:rootVegetable', 'cover', 'drugged', 'honey', 'parasiteFed', 'plantGrew', 'plantCovers', 'plantNew', 'specDropped'];
    expect(events.filter((e) => !seen.has(e))).toEqual([]);
    // `counterIgnore` is rare with bots (a taker with two defences at a plant that has not struck): see the engine's tests
    expect(['takePlantFood', 'takeCover', 'plantAttack', 'parasiteFeed', 'playPlantTrait', 'growFirst'].filter((t) => !intents.has(t as Intent['t']))).toEqual([]);
  }, 400000);
});
