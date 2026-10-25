// Per-player view: hides other hands, the deck and the face-down side of other players' animals.
import type { Cid, GameState, Pid } from './types';

export interface PlayerView extends Omit<GameState, 'cards' | 'deck' | 'rng' | 'seed' | 'players'> {
  me: Pid | null;
  deckCount: number;
  /** Only cards this viewer may see. */
  cards: Record<Cid, string>;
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
  const players = s.players.map((p) => {
    const mine = p.id === me;
    if (mine) {
      p.hand.forEach(show);
      p.discard.forEach(show);
    }
    return { ...p, hand: mine ? [...p.hand] : null, handCount: p.hand.length, discard: mine ? [...p.discard] : null, discardCount: p.discard.length };
  });
  // no seed or RNG state: with the engine in hand they would reveal every hidden card
  const { cards: _c, deck, rng: _r, seed: _s, players: _p, log, ...rest } = s;
  return { ...structuredClone(rest), log: opts.log === false ? [] : [...log], me, deckCount: deck.length, cards: visible, players };
}
