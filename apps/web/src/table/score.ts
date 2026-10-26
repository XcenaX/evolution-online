// Running score shown on the seats: what a player would get if every animal of theirs survived right now.
import { TRAITS, isOff, type PlayerView } from '@evo/engine';

export function liveScore(v: PlayerView, pid: string): number {
  const p = v.players.find((x) => x.id === pid);
  if (!p) return 0;
  let total = 0;
  for (const id of p.animals) {
    const a = v.animals[id];
    if (!a) continue;
    total += 2 + a.traits.length;
    // (a trait under a Neoplasm still scores its card, not its «+N»)
    for (const t of a.traits) if (!isOff(a, t.cid)) total += TRAITS[t.trait].food;
    // Continents: +1 for every animal in the Ocean
    if (a.loc === 'ocean') total += 1;
  }
  // a pair card is one card: one point for its owner
  total += v.links.filter((l) => v.animals[l.a]?.owner === pid).length;
  // Trematode: +1 for each animal of its pair, for the owner of the animals
  total += 2 * v.links.filter((l) => l.trait === 'trematode' && v.animals[l.a]?.owner === pid).length;
  // Regeneration: the trait cards of an eaten animal still count
  for (const r of v.remnants ?? []) if (r.owner === pid) total += r.traits.length;
  return total;
}

export const SCORE_TIP = 'Очки, если все животные доживут до конца игры';
