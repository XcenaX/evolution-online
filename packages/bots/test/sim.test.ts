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
});
