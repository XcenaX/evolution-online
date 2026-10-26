// Test helpers: build a bare table and jump straight into a phase.
import { createGame, apply, type Cid, type GameState, type Intent, type PairTraitId, type TraitId } from '../src';

export const P = ['A', 'B', 'C', 'D', 'E', 'F', 'G', 'H'];

export function table(players = 2, seed: string | number = 1): GameState {
  const s = createGame({ seed, players: P.slice(0, players).map((id) => ({ id, name: id })) });
  // put every hand back on top of the deck: tests place what they need explicitly
  for (const p of s.players) s.deck.unshift(...p.hand.splice(0));
  s.first = 0;
  s.current = 0;
  s.log = [];
  return s;
}

const take = (s: GameState): Cid => {
  const cid = s.deck.pop();
  if (cid === undefined) throw new Error('deck empty');
  return cid;
};

export function animal(s: GameState, owner: string, traits: TraitId[] = []): Cid {
  const id = take(s);
  s.animals[id] = {
    id,
    owner,
    traits: traits.map((trait) => ({ cid: take(s), trait })),
    food: 0,
    blue: 0,
    hibernating: false,
    hibernatedLastTurn: false,
    carnivoreUsed: false,
    piracyUsed: false,
    mimicryUsed: false,
    poisoned: false,
    grazingUsed: false,
  };
  s.players.find((p) => p.id === owner)!.animals.push(id);
  return id;
}

export function link(s: GameState, trait: PairTraitId, a: Cid, b: Cid): void {
  s.links.push({ id: s.nextLinkId++, cid: take(s), trait, a, b, owner: s.animals[a].owner, used: false });
}

/** Give cards from the deck to a hand: returns their cids. */
export function hand(s: GameState, pid: string, defs: string[]): Cid[] {
  return defs.map((def) => {
    const cid = take(s);
    s.cards[cid] = def;
    s.players.find((p) => p.id === pid)!.hand.push(cid);
    return cid;
  });
}

export function feeding(s: GameState, food: number, current = 0): GameState {
  s.phase = 'feeding';
  s.current = current;
  s.feeding = { food, dice: [], mainDone: false, acted: false, idleStreak: 0 };
  return s;
}

export function run(s: GameState, ...intents: Intent[]): GameState {
  for (const i of intents) s = apply(s, i);
  return s;
}
