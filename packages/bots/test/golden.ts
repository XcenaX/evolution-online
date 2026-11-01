// Golden replays: games without the Plants must stay byte-for-byte what they were, saved rooms included.
//   pnpm exec tsx packages/bots/test/golden.ts   — rewrites the files. Do that ONLY for a deliberate change of those games.
import { createHash } from 'node:crypto';
import { readFileSync, writeFileSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { apply, createGame, viewFor, type CardSet, type GameState, type Intent, type NewGameOptions } from '@evo/engine';
import { BOTS, actor, type BotKind } from '../src/bots';
import { botRand } from '../src/runner';

const here = dirname(fileURLToPath(import.meta.url));
export const HASHES = join(here, 'golden-hashes.json');
export const SAVES = join(here, 'golden-saves.json');

/** Every combination of the optional sets that existed before the Plants. */
export const COMBOS: CardSet[][] = [[], ['gift'], ['fly'], ['continents'], ['gift', 'fly'], ['gift', 'continents'], ['fly', 'continents'], ['gift', 'fly', 'continents']].map((x) => [
  'base',
  ...(x as CardSet[]),
]);
export const MODES = [{}, { short: true }, { gambler: true }, { short: true, gambler: true }] as const;

const sha = (x: string) => createHash('sha256').update(x).digest('hex').slice(0, 24);

/** Everything a game produces: the whole final state with its log, and what a player is shown of it. */
export const stateHash = (s: GameState) => sha(JSON.stringify(s) + JSON.stringify(viewFor(s, s.players[0].id)));

export interface Spec {
  key: string;
  opts: NewGameOptions;
  kinds: BotKind[];
  seed: number;
}

export function specs(): Spec[] {
  const out: Spec[] = [];
  COMBOS.forEach((sets, c) =>
    MODES.forEach((mode, m) => {
      for (let g = 0; g < 3; g++) {
        const n = 2 + ((c + m * 2 + g * 3) % 7);
        const seed = 1000 * (c + 1) + 100 * m + g;
        const kinds = Array.from({ length: n }, (_, i): BotKind => ((i + g) % 2 ? 'random' : 'heuristic'));
        const players = kinds.map((k, i) => ({ id: `p${i + 1}`, name: `${k}-${i + 1}`, isBot: true }));
        out.push({ key: `${sets.join('+')}|${Object.keys(mode).join('+') || 'plain'}|${n}p|${seed}`, opts: { seed, players, sets, ...mode }, kinds, seed });
      }
    }),
  );
  return out;
}

/** A bot game, as the runner plays it, keeping the intents. */
export function play(sp: Spec): { state: GameState; intents: Intent[] } {
  let s = createGame(sp.opts);
  const rand = botRand(sp.seed * 7919 + 13);
  const intents: Intent[] = [];
  for (let who = actor(s); who; who = actor(s)) {
    const kind = sp.kinds[s.players.findIndex((p) => p.id === who)];
    const i = BOTS[kind].choose(s, who, rand);
    intents.push(i);
    s = apply(s, i);
  }
  return { state: s, intents };
}

export interface Save {
  opts: NewGameOptions;
  intents: Intent[];
  hash: string;
}

/** The shortest game of every combination: its intents are replayed as a saved room would be. */
export function buildSaves(): Save[] {
  return COMBOS.map((sets) => {
    const key = sets.join('+');
    const best = specs()
      .filter((x) => x.key.startsWith(`${key}|`))
      .map((sp) => ({ sp, ...play(sp) }))
      .sort((a, b) => a.intents.length - b.intents.length)[0];
    return { opts: best.sp.opts, intents: best.intents, hash: stateHash(best.state) };
  });
}

if (process.argv[1] && fileURLToPath(import.meta.url) === process.argv[1]) {
  const hashes: Record<string, string> = {};
  for (const sp of specs()) hashes[sp.key] = stateHash(play(sp).state);
  writeFileSync(HASHES, JSON.stringify(hashes, null, 1) + '\n');
  writeFileSync(SAVES, JSON.stringify(buildSaves()) + '\n');
  console.log(Object.keys(hashes).length, 'hashes');
}

export const readJson = <T>(path: string): T => JSON.parse(readFileSync(path, 'utf8'));
