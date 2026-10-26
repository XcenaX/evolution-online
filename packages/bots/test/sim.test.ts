import { describe, expect, it } from 'vitest';
import { playGame } from '../src';

describe('bot tournament smoke', () => {
  it('finishes games for 2–8 players without errors or lost cards', () => {
    for (let g = 0; g < 28; g++) {
      const n = 2 + (g % 7);
      const run = playGame(1000 + g, Array.from({ length: n }, (_, i) => (i % 2 ? 'random' : 'heuristic')), { check: true });
      expect(run.error).toBeUndefined();
      expect(run.state.phase).toBe('gameOver');
      expect(run.state.result!.winners.length).toBeGreaterThan(0);
    }
  });

  it('plays with the gift set and «Время летать» too', () => {
    for (let g = 0; g < 18; g++) {
      const n = 2 + (g % 5);
      const sets = g % 2 ? (['base', 'fly'] as const) : (['base', 'gift', 'fly'] as const);
      const run = playGame(2000 + g, Array.from({ length: n }, (_, i) => (i % 2 ? 'random' : 'heuristic')), { check: true, sets: [...sets] });
      expect(run.error).toBeUndefined();
      expect(run.state.phase).toBe('gameOver');
    }
  });

  it('plays with «Континенты», alone and with all the other sets', () => {
    for (let g = 0; g < 14; g++) {
      const n = 2 + (g % 7);
      const sets = g % 2 ? (['base', 'continents'] as const) : (['base', 'gift', 'fly', 'continents'] as const);
      const run = playGame(3000 + g, Array.from({ length: n }, (_, i) => (i % 2 ? 'random' : 'heuristic')), { check: true, sets: [...sets] });
      expect(run.error).toBeUndefined();
      expect(run.state.phase).toBe('gameOver');
      expect(run.state.result!.scores.every((x) => x.ocean !== undefined)).toBe(true);
    }
  });
});
