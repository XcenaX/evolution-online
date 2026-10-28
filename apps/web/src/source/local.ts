// Local game: the engine runs in the browser; bots move only when the table has shown everything so far.
import { createGameWithFrames, type CardSet, type Frame, type GameState, type Intent, type Pid } from '@evo/engine';
import { BOTS, actor, botRand, type BotKind } from '@evo/bots';
import { step, updateFor, type GameUpdate } from '@evo/protocol';
import type { GameSource } from './types';

export interface LocalOptions {
  me: { id: Pid; name: string };
  bots: { name: string; kind: BotKind }[];
  seed?: number;
  sets?: CardSet[];
  /** Short game: half of every kind of card. */
  short?: boolean;
  /** Gambler mode: lots of Anglerfish, each guarding only itself. */
  gambler?: boolean;
  /** Pause before a bot acts, after the table went idle. */
  thinkMs?: number;
  /** Dev / browser checks: start from this hand-made position (its players must match `me` and the bots). */
  state?: GameState;
}

export function localSource(opts: LocalOptions): GameSource {
  const seed = opts.seed ?? Date.now();
  const rand = botRand(seed);
  const players = [{ id: opts.me.id, name: opts.me.name }, ...opts.bots.map((b, i) => ({ id: `bot${i + 1}`, name: b.name, isBot: true }))];
  const kinds = new Map(opts.bots.map((b, i) => [`bot${i + 1}`, b.kind]));
  const created = opts.state ? { state: opts.state, frames: [] as Frame[] } : createGameWithFrames({ seed, players, sets: opts.sets, short: opts.short, gambler: opts.gambler });
  let state: GameState = created.state;
  let seq = 0;
  let last: GameUpdate = updateFor(seq, state, created.frames, opts.me.id);
  const subs = new Set<(u: GameUpdate) => void>();
  let timer: ReturnType<typeof setTimeout> | undefined;
  let closed = false;

  const publish = (frames: Frame[]) => {
    last = updateFor(++seq, state, frames, opts.me.id);
    for (const cb of subs) cb(last);
  };

  return {
    mode: 'local',
    me: opts.me.id,
    onUpdate(cb) {
      subs.add(cb);
      cb(last);
      return () => subs.delete(cb);
    },
    send(intent: Intent) {
      const r = step(state, intent);
      state = r.state;
      publish(r.frames);
    },
    idle() {
      clearTimeout(timer);
      const who = actor(state);
      if (closed || !who || who === opts.me.id) return;
      timer = setTimeout(() => {
        if (closed || actor(state) !== who) return;
        const r = step(state, BOTS[kinds.get(who) ?? 'heuristic'].choose(state, who, rand));
        state = r.state;
        publish(r.frames);
      }, opts.thinkMs ?? 350);
    },
    close() {
      closed = true;
      clearTimeout(timer);
      subs.clear();
    },
  };
}
