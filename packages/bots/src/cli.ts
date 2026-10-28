// pnpm sim -- --games 500 --players 2-6 --bots heuristic,random --check
import { playGame } from './runner';
import type { BotKind } from './bots';
import type { CardSet } from '@evo/engine';

const args = process.argv.slice(2);
const arg = (name: string, def: string) => {
  const i = args.indexOf(`--${name}`);
  return i >= 0 ? args[i + 1] : def;
};
const games = Number(arg('games', '200'));
const [pMin, pMax] = arg('players', '2-4').split('-').map(Number);
const kinds = arg('bots', 'heuristic,random').split(',') as BotKind[];
const check = args.includes('--check');
const short = args.includes('--short');
const gambler = args.includes('--gambler');
const seed0 = Number(arg('seed', '1'));
const sets = arg('sets', 'base').split(',') as CardSet[];

const wins: Record<string, number> = {};
const seats: Record<string, number> = {};
let errors = 0;
let turns = 0;
let steps = 0;
const t0 = Date.now();
for (let g = 0; g < games; g++) {
  const n = pMax ? pMin + (g % (pMax - pMin + 1)) : pMin;
  const lineup = Array.from({ length: n }, (_, i) => kinds[(i + g) % kinds.length]);
  const run = playGame(seed0 + g, lineup, { check, sets, short, gambler });
  steps += run.steps;
  if (run.error) {
    errors++;
    if (errors <= 3) console.log(`game seed=${seed0 + g} lineup=${lineup.join(',')}: ${run.error}`);
    continue;
  }
  turns += run.state.turn;
  lineup.forEach((k) => (seats[k] = (seats[k] ?? 0) + 1));
  const winners = run.state.result!.winners;
  for (const w of winners) {
    const k = lineup[run.state.players.findIndex((p) => p.id === w)];
    wins[k] = (wins[k] ?? 0) + 1 / winners.length;
  }
}
const ok = games - errors;
console.log(`games ${games}, errors ${errors}, avg turns ${(turns / Math.max(ok, 1)).toFixed(1)}, avg steps ${(steps / games).toFixed(0)}, ${Date.now() - t0} ms`);
for (const k of Object.keys(seats)) console.log(`  ${k}: win rate per seat ${((wins[k] ?? 0) / seats[k] * 100).toFixed(1)}%`);
if (errors) process.exit(1);
