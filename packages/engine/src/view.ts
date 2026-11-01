// Per-player view: hides other hands, the deck and the face-down side of other players' animals.
import type { Cid, GameState, Pid, PlantsState } from './types';

export interface PlayerView extends Omit<GameState, 'cards' | 'deck' | 'rng' | 'seed' | 'players' | 'plants'> {
  me: Pid | null;
  deckCount: number;
  /** Only cards this viewer may see. */
  cards: Record<Cid, string>;
  /** «Растения»: the table and the piles; of the plant deck only its size. */
  plants?: Omit<PlantsState, 'deck'> & { deckCount: number };
  players: (Omit<GameState['players'][number], 'hand' | 'discard'> & { hand: Cid[] | null; handCount: number; discard: Cid[] | null; discardCount: number })[];
}

export function viewFor(s: GameState, me: Pid | null, opts: { log?: boolean } = {}): PlayerView {
  const visible: Record<Cid, string> = {};
  const show = (cid: Cid) => (visible[cid] = s.cards[cid]);
  for (const a of Object.values(s.animals)) {
    for (const t of a.traits) show(t.cid);
    // an animal's card face (its trait side) is visible only to its owner — and to everyone at game end
    if (a.owner === me || s.phase === 'gameOver') show(a.id);
  }
  for (const l of s.links) show(l.cid);
  for (const cid of s.shells ?? []) show(cid);
  for (const r of s.remnants ?? []) for (const t of r.traits) show(t.cid);
  if (s.plants) {
    for (const p of s.plants.table) {
      for (const t of p.traits) show(t.cid);
      if (p.cid !== undefined) show(p.cid);
    }
    for (const l of s.plants.links) show(l.cid);
    s.plants.trash.forEach(show);
  }
  const players = s.players.map((p) => {
    const mine = p.id === me;
    if (mine) {
      p.hand.forEach(show);
      p.discard.forEach(show);
    }
    return { ...p, hand: mine ? [...p.hand] : null, handCount: p.hand.length, discard: mine ? [...p.discard] : null, discardCount: p.discard.length };
  });
  // no seed or RNG state: with the engine in hand they would reveal every hidden card
  const { cards: _c, deck, rng: _r, seed: _s, players: _p, log, plants, ...rest } = s;
  const out: PlayerView = { ...structuredClone(rest), log: opts.log === false ? [] : [...log], me, deckCount: deck.length, cards: visible, players };
  if (plants) {
    // what lies in the plant deck is nobody's business
    const { deck: plantDeck, ...table } = plants;
    out.plants = { ...structuredClone(table), deckCount: plantDeck.length };
  }
  // only the defender may know which of their face-down animals are Anglerfish
  if (out.pending?.kind === 'defense' && out.pending.who !== me) out.pending.options = out.pending.options.filter((o) => o.t !== 'angler' && o.t !== 'anglerPlant');
  // which cards are in a hand is nobody else's business (Regeneration picks one of them)
  if (out.pending?.kind === 'regenerate' && out.pending.who !== me) out.pending.options = [];
  return out;
}
