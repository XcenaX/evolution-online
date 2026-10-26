// Running score shown on the seats: what a player would get if every animal of theirs survived right now.
import { TRAITS, type PlayerView } from '@evo/engine';

export function liveScore(v: PlayerView, pid: string): number {
  const p = v.players.find((x) => x.id === pid);
  if (!p) return 0;
  let total = 0;
  for (const id of p.animals) {
    const a = v.animals[id];
    if (!a) continue;
    total += 2 + a.traits.length;
    for (const t of a.traits) total += TRAITS[t.trait].food;
  }
  // a pair card is one card: one point for its owner
  total += v.links.filter((l) => v.animals[l.a]?.owner === pid).length;
  return total;
}

export const SCORE_TIP = 'Очки, если все животные доживут до конца игры';
