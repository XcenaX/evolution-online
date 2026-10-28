import { apply, cardCount, createGame, type CardSet, type GameState } from '@evo/engine';
import { BOTS, actor, type BotKind } from './bots';

/** Small seeded generator for bot decisions (kept apart from the engine RNG). */
export function botRand(seed: number): () => number {
  let x = seed | 0 || 1;
  return () => {
    x ^= x << 13;
    x ^= x >>> 17;
    x ^= x << 5;
    return (x >>> 0) / 4294967296;
  };
}

export interface GameRun {
  state: GameState;
  steps: number;
  error?: string;
}

export function playGame(seed: number, kinds: BotKind[], opts: { check?: boolean; maxSteps?: number; sets?: CardSet[]; short?: boolean; gambler?: boolean } = {}): GameRun {
  const players = kinds.map((k, i) => ({ id: `p${i + 1}`, name: `${k}-${i + 1}`, isBot: true }));
  let s = createGame({ seed, players, sets: opts.sets, short: opts.short, gambler: opts.gambler });
  const total = cardCount(s);
  const rand = botRand(seed * 7919 + 13);
  const max = opts.maxSteps ?? 20000;
  let steps = 0;
  try {
    for (let who = actor(s); who; who = actor(s)) {
      if (++steps > max) return { state: s, steps, error: `no end after ${max} steps (turn ${s.turn}, ${s.phase})` };
      const kind = kinds[s.players.findIndex((p) => p.id === who)];
      s = apply(s, BOTS[kind].choose(s, who, rand));
      if (opts.check && cardCount(s) !== total) return { state: s, steps, error: `cards ${cardCount(s)} != ${total}` };
    }
  } catch (e) {
    return { state: s, steps, error: String((e as Error).stack ?? e) };
  }
  return { state: s, steps };
}
