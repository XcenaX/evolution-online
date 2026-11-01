import { PLANTS, apply, cardCount, createGame, plantCardCount, type CardSet, type GameState } from '@evo/engine';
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

/** What must always hold on the table of plants. Null: all is well. */
export function plantProblem(s: GameState): string | null {
  const ps = s.plants;
  if (!ps) return null;
  const ids = new Set(ps.table.map((p) => p.id));
  if (plantCardCount(s) !== 36) return `plant cards ${plantCardCount(s)} != 36`;
  for (const p of ps.table) {
    if (p.food < 0 || p.food > PLANTS[p.kind].max) return `plant ${p.id} (${p.kind}) has ${p.food} food`;
    if (p.covers < 0) return `plant ${p.id} has ${p.covers} covers`;
    if (p.host !== undefined && !ids.has(p.host)) return `parasite ${p.id} has no host`;
    if ((p.kind === 'parasitic') !== (p.host !== undefined)) return `plant ${p.id} (${p.kind}) and its host do not match`;
  }
  for (const l of ps.links) if (!ids.has(l.a) || !ids.has(l.b)) return `Mycorrhiza ${l.cid} joins a dead plant`;
  for (const a of Object.values(s.animals)) for (const t of a.traits) if (t.plant !== undefined && !ids.has(t.plant)) return `animal ${a.id} is bound to a dead plant`;
  return null;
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
      const trouble = opts.check ? plantProblem(s) : null;
      if (trouble) return { state: s, steps, error: trouble };
    }
  } catch (e) {
    return { state: s, steps, error: String((e as Error).stack ?? e) };
  }
  return { state: s, steps };
}
