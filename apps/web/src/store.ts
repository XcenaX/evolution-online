// Local game: the engine runs in the browser, bots answer with a small delay.
import { create } from 'zustand';
import { apply, createGame, IllegalIntent, type Cid, type GameState, type Intent } from '@evo/engine';
import { BOTS, actor, botRand, type BotKind } from '@evo/bots';

export const ME = 'me';
const BOT_NAMES = ['Дарвин', 'Ламарк', 'Мендель', 'Уоллес', 'Гексли', 'Докинз', 'Кювье'];

/** What the human is in the middle of selecting. */
export type Selection =
  | { kind: 'none' }
  | { kind: 'card'; cid: Cid }
  | { kind: 'trait'; cid: Cid; side: 0 | 1; first?: Cid }
  | { kind: 'animal'; id: Cid }
  | { kind: 'attack'; predator: Cid }
  | { kind: 'piracy'; pirate: Cid };

interface Store {
  game: GameState | null;
  bots: BotKind[];
  sel: Selection;
  error: string | null;
  botDelay: number;
  start(botCount: number, kind: BotKind): void;
  act(i: Intent): void;
  select(s: Selection): void;
  quit(): void;
}

let timer: ReturnType<typeof setTimeout> | undefined;
let rand = botRand(Date.now());

export const useGame = create<Store>((set, get) => {
  const pump = () => {
    clearTimeout(timer);
    const s = get().game;
    if (!s) return;
    const who = actor(s);
    if (!who || who === ME) return;
    timer = setTimeout(() => {
      const g = get().game;
      if (!g || actor(g) !== who) return;
      const kind = get().bots[g.players.findIndex((p) => p.id === who) - 1] ?? 'heuristic';
      set({ game: apply(g, BOTS[kind].choose(g, who, rand)) });
      pump();
    }, get().botDelay);
  };

  return {
    game: null,
    bots: [],
    sel: { kind: 'none' },
    error: null,
    botDelay: 550,
    start(botCount, kind) {
      const seed = Date.now();
      rand = botRand(seed);
      const players = [{ id: ME, name: 'Вы' }, ...Array.from({ length: botCount }, (_, i) => ({ id: `bot${i + 1}`, name: BOT_NAMES[i], isBot: true }))];
      set({ game: createGame({ seed, players }), bots: Array(botCount).fill(kind), sel: { kind: 'none' }, error: null });
      pump();
    },
    act(i) {
      const g = get().game;
      if (!g) return;
      try {
        set({ game: apply(g, i), sel: { kind: 'none' }, error: null });
      } catch (e) {
        set({ error: e instanceof IllegalIntent ? 'Так нельзя' : String(e) });
      }
      pump();
    },
    select(sel) {
      set({ sel, error: null });
    },
    quit() {
      clearTimeout(timer);
      set({ game: null, sel: { kind: 'none' } });
    },
  };
});
