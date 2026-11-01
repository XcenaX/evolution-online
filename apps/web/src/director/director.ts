// The Director plays game updates one event at a time so people can follow what happens.
// While frames are queued the table shows the view of the frame being played (switched at the moment of
// impact of its effect); when the queue is empty it shows the final view, the legal actions, and tells the
// source it is idle (local bots move only then).
import { create } from 'zustand';
import type { Animal, Cid, GameEvent, Intent, Loc, Pid, Plant, PlantKind, PlayerView, TraitId } from '@evo/engine';
import { eventBeatMs, type GameUpdate, type ViewFrame } from '@evo/protocol';
import type { GameSource } from '../source/types';
import { plantShort, type PlantSide } from '../table/plants';
import { describe, type LineKind } from '../text';
import { choreograph } from './choreo';
import type { Pt, Target } from './dom';

export type Speed = 1 | 2 | 4;
export type PhaseShown = 'development' | 'food' | 'feeding' | 'extinction' | 'growth' | 'gameOver';

export type FxSpec =
  | { kind: 'banner'; text: string; sub?: string; tone: 'turn' | 'phase' | 'last' | 'end'; phase?: PhaseShown; ms: number }
  | {
      kind: 'fly';
      body: 'back' | 'token' | 'trait' | 'plant';
      /** `green`: the shelter token of the Plants. */
      color?: 'red' | 'blue' | 'yellow' | 'green';
      trait?: TraitId;
      /** `plant`: the kind of plant card that flies. */
      plant?: PlantKind;
      from: Target;
      to: Target;
      ms: number;
      /** Size of the flying thing in px (width). */
      size?: number;
      endScale?: number;
      arc?: number;
    }
  | { kind: 'floater'; at: Target; text: string; tone: 'info' | 'good' | 'bad' | 'hunt' | 'food' | 'trait'; trait?: TraitId; ms: number }
  | { kind: 'dice'; values: number[]; total?: number; label: string; at: Target; big?: boolean; result?: 'good' | 'bad'; ms: number }
  | { kind: 'arrow'; from: Target; to: Target; tone: 'attack' | 'mimicry' | 'steal'; ms: number }
  /** `side` instead of `trait`: the plant side of a card, played on a plant. */
  | { kind: 'showcase'; trait?: TraitId; side?: PlantSide; from: Pt; to: Target; by: string; pair: boolean; ms: number }
  | { kind: 'poof'; at: Target; ms: number }
  /** Ink cloud: a dark puff over an animal. */
  | { kind: 'ink'; at: Target; ms: number }
  /** A food token rising off an animal and fading (food is cleared at the end of a turn). */
  | { kind: 'vanish'; at: Pt; color: 'red' | 'blue' | 'green'; ms: number }
  | { kind: 'bite'; at: Target; ms: number }
  | { kind: 'pulse'; from: Target; to: Target; color: string; ms: number }
  /** An animal with all its cards sliding to another place on the table (Continents: to another location). `from` —
   *  the bottom centre of its card where it lay; `w` and `r` — its width and art ratio there. */
  | { kind: 'slide'; animal: Animal; view: PlayerView; label: string; mine: boolean; size: 'lg' | 'md' | 'sm'; w: number; r: number; from: Pt; to: Target; ms: number }
  /** A big explaining panel in the middle of the table (ЭСБМ «КТО ХОДИТ ПЕРВЫМ»). */
  | { kind: 'panel'; panel: Panel; ms: number };

/** What a centre panel shows. `view` is the table as of the moment (for colours and the animals' looks). */
export type Panel = { view: PlayerView; me: Pid } & (
  | { t: 'turn'; turn: number; last: boolean; first: Pid }
  | { t: 'food'; dice: number[]; food: number; banks?: Record<Loc, number>; diceAt?: { laurasia: number[]; gondwana: number[] } }
  | { t: 'attack'; predator: Animal; target: Animal; labels: Record<Cid, string>; via?: 'ambush' | 'anglerfish' }
  | { t: 'ambush'; predator: Animal; target: Animal; labels: Record<Cid, string> }
  /** A carnivorous plant attacks or strikes back; `name`: the plant's name on the table. */
  | { t: 'plantAttack'; plant: Plant; name: string; target: Animal; counter?: boolean; ignore?: TraitId; labels: Record<Cid, string> }
  | { t: 'angler'; angler: Animal; predator: Animal; labels: Record<Cid, string> }
  | {
      t: 'outcome';
      result: 'eaten' | 'escaped' | 'caught' | 'tail' | 'mimicry' | 'shell' | 'ink';
      predator?: Animal;
      /** A carnivorous plant ate it. */
      plant?: Plant;
      plantName?: string;
      target: Animal;
      to?: Animal;
      roll?: number;
      trait?: TraitId;
      labels: Record<Cid, string>;
    }
  | { t: 'extinction'; dead: { animal: Animal; reason: 'hunger' | 'poison' }[]; labels: Record<Cid, string> }
  | { t: 'end'; winners: Pid[] }
);

export type Fx = FxSpec & { id: number };

/** A temporary CSS state of an animal (`a<cid>`) or a trait chip (`t<cid>`). */
export interface Mark {
  cls: string;
  id: number;
  dx?: number;
  dy?: number;
}

export interface LogLine {
  id: number;
  text: string;
  kind: LineKind;
}

export interface DirectorState {
  me: Pid;
  mode: 'local' | 'online' | null;
  /** What the table renders now. */
  view: PlayerView | null;
  /** Legal actions — non-empty only when idle and it is my move. */
  legal: Intent[];
  idle: boolean;
  playing: boolean;
  queued: number;
  speed: Speed;
  phase: PhaseShown;
  /** The event being played right now (for the status line). */
  current: GameEvent | null;
  log: LogLine[];
  labels: Record<Cid, string>;
  /** «Растения»: the name of each plant seen so far, the second of a kind with a number. */
  plantNames: Record<number, string>;
  fx: Fx[];
  marks: Record<string, Mark>;
  /** Things already in the view but not to be shown yet (`a<cid>` animal, `h<cid>` hand card). */
  hidden: Record<string, true>;
  error: string | null;
}

const SPEED_KEY = 'evo.speed';
const readSpeed = (): Speed => {
  try {
    const n = Number(localStorage.getItem(SPEED_KEY));
    return n === 2 || n === 4 ? n : 1;
  } catch {
    return 1;
  }
};

const initial = (): Omit<DirectorState, 'speed'> => ({
  me: '',
  mode: null,
  view: null,
  legal: [],
  idle: false,
  playing: false,
  queued: 0,
  phase: 'development',
  current: null,
  log: [],
  labels: {},
  plantNames: {},
  fx: [],
  marks: {},
  hidden: {},
  error: null,
});

export const useDirector = create<DirectorState>(() => ({ ...initial(), speed: readSpeed() }));
const set = useDirector.setState;
const get = useDirector.getState;

// ------------------------------------------------------------------------------------------ playback internals

let source: GameSource | null = null;
let unsub: (() => void) | null = null;
let queue: ViewFrame[] = [];
let final: GameUpdate | null = null;
let lastSeq = -1;
let epoch = 0;
let timers: ReturnType<typeof setTimeout>[] = [];
let uid = 1;
let counters: Record<string, number> = {};
let plantCounters: Record<string, number> = {};
/** Set after sending an intent until the next update arrives (no double clicks). */
let sent = false;

function later(ms: number, fn: () => void) {
  const e = epoch;
  const t = setTimeout(() => {
    timers = timers.filter((x) => x !== t);
    if (e === epoch) fn();
  }, Math.max(0, ms));
  timers.push(t);
}

function cancelAll() {
  epoch++;
  for (const t of timers) clearTimeout(t);
  timers = [];
}

const nameOf = (v: PlayerView | null, pid: string) => v?.players.find((p) => p.id === pid)?.name ?? pid;

/** Plant names, in the order they were seen: «Злак», then «Злак 2» for the next one of the kind, dead or alive. */
function ensurePlantNames(v: PlayerView) {
  let names = get().plantNames;
  for (const p of v.plants?.table ?? [])
    if (!names[p.id]) {
      const n = (plantCounters[p.kind] = (plantCounters[p.kind] ?? 0) + 1);
      names = { ...names, [p.id]: n > 1 ? `${plantShort(p.kind)} ${n}` : plantShort(p.kind) };
    }
  if (names !== get().plantNames) set({ plantNames: names });
}

const plantNameOf = (id: number) => get().plantNames[id] ?? 'растение';
/** The name of an animal; a negative id is a carnivorous plant in an attack. */
const nameOfAnimal = (cid: Cid) => (cid < 0 ? plantNameOf(-cid) : (get().labels[cid] ?? 'животное'));

/** Labels «Ламарк · 2» for animals, in the order they were played; animals seen without the event get the next number. */
function ensureLabels(v: PlayerView) {
  ensurePlantNames(v);
  const labels = { ...get().labels };
  let changed = false;
  for (const p of v.players)
    for (const id of p.animals)
      if (!labels[id]) {
        counters[p.id] = (counters[p.id] ?? 0) + 1;
        labels[id] = `${p.name} · ${v.animals[id]?.no ?? counters[p.id]}`;
        changed = true;
      }
  if (changed) set({ labels });
}

function labelNew(by: string, animal: Cid, v: PlayerView) {
  if (get().labels[animal]) return;
  counters[by] = (counters[by] ?? 0) + 1;
  set({ labels: { ...get().labels, [animal]: `${nameOf(v, by)} · ${v.animals[animal]?.no ?? counters[by]}` } });
}

function pushLog(e: GameEvent, v: PlayerView) {
  const line = describe(e, { who: (pid) => nameOf(v, pid), an: nameOfAnimal, pl: plantNameOf });
  if (!line) return;
  const log = [...get().log, { id: uid++, ...line }];
  set({ log: log.length > 400 ? log.slice(-400) : log });
}

// (while new plants wait for `growFirst`, the engine's phase is still 'feeding')
const phaseOfView = (v: PlayerView): PhaseShown => (v.phase === 'gameOver' ? 'gameOver' : v.pending?.kind === 'growFirst' ? 'growth' : v.phase);

// ------------------------------------------------------------------------------------------ frame builder (used by choreo)

export interface Beat {
  me: Pid;
  prev: PlayerView;
  next: PlayerView;
  /** Name of a player as of the frame. */
  who(pid: string): string;
  label(cid: Cid): string;
  /** Name of a plant. */
  plant(id: number): string;
  /** Spawn an effect `at` ms (×1) into the beat; it lives `spec.ms` (×1). */
  fx(spec: FxSpec, at?: number): void;
  mark(key: string, cls: string, at: number, dur: number, extra?: Partial<Mark>): void;
  hide(key: string): void;
  reveal(key: string, at: number, arriveCls?: string): void;
  /** Show the frame's view at this moment (×1 ms); before it the previous view stays. */
  switchAt(ms: number): void;
}

function addFx(spec: FxSpec) {
  const sp = get().speed;
  const f = { ...spec, ms: spec.ms / sp, id: uid++ } as Fx;
  set({ fx: [...get().fx, f] });
  later(f.ms + 60, () => set({ fx: get().fx.filter((x) => x.id !== f.id) }));
}

function setMark(key: string, m: Mark | null) {
  const marks = { ...get().marks };
  if (m) marks[key] = m;
  else delete marks[key];
  set({ marks });
}

function playNext() {
  const frame = queue.shift();
  if (!frame) return finish();
  const s = get();
  const prev = s.view ?? frame.view;
  const next = frame.view;
  const sp = s.speed;
  const beatMs = eventBeatMs(frame.e);
  set({ playing: true, idle: false, legal: [], queued: queue.length, current: frame.e });
  if (frame.e.e === 'animalPlayed' || frame.e.e === 'born') labelNew(frame.e.by, frame.e.animal, next);
  ensurePlantNames(next);
  pushLog(frame.e, next);

  let switched = false;
  const doSwitch = () => {
    if (switched) return;
    switched = true;
    const e = frame.e;
    const phase: PhaseShown | null = e.e === 'phase' ? e.phase : e.e === 'gameOver' ? 'gameOver' : null;
    set({ view: next, ...(phase ? { phase } : {}) });
    ensureLabels(next);
  };
  let switchMs = 0;
  const beat: Beat = {
    me: s.me,
    prev,
    next,
    who: (pid) => (pid === s.me ? 'Ты' : nameOf(next, pid)),
    label: nameOfAnimal,
    plant: plantNameOf,
    fx: (spec, at = 0) => (at <= 0 ? addFx(spec) : later(at / sp, () => addFx(spec))),
    mark: (key, cls, at, dur, extra) => {
      const m: Mark = { cls, id: uid++, ...extra };
      later(at / sp, () => setMark(key, m));
      later((at + dur) / sp, () => {
        if (get().marks[key]?.id === m.id) setMark(key, null);
      });
    },
    hide: (key) => set({ hidden: { ...get().hidden, [key]: true } }),
    reveal: (key, at, arriveCls) =>
      later(at / sp, () => {
        const hidden = { ...get().hidden };
        delete hidden[key];
        set({ hidden });
        if (arriveCls) beat.mark(key, arriveCls, 0, 450);
      }),
    switchAt: (ms) => (switchMs = ms),
  };
  try {
    choreograph(frame.e, beat);
  } catch (err) {
    console.error('choreography failed', err);
  }
  if (switchMs <= 0) doSwitch();
  else later(switchMs / sp, doSwitch);
  later(beatMs / sp, () => {
    doSwitch();
    playNext();
  });
}

function finish() {
  const u = final;
  set({
    playing: false,
    queued: 0,
    current: null,
    marks: {},
    hidden: {},
    ...(u ? { view: u.view, legal: sent ? [] : u.legal, idle: true, phase: phaseOfView(u.view) } : {}),
  });
  if (u) ensureLabels(u.view);
  source?.idle();
}

function onUpdate(u: GameUpdate) {
  if (u.seq <= lastSeq) return;
  lastSeq = u.seq;
  sent = false;
  final = u;
  queue.push(...u.frames);
  set({ queued: queue.length, error: null });
  if (!get().playing) {
    if (!get().view && !u.frames.length) {
      // first sight of a game in progress (resync / rejoin): snap
      set({ view: u.view, phase: phaseOfView(u.view) });
    }
    if (queue.length) playNext();
    else finish();
  }
}

// ------------------------------------------------------------------------------------------ public API

export const director = {
  /** Start showing a game source. The same source re-attached (React strict mode) keeps its progress. */
  attach(src: GameSource) {
    if (src !== source) {
      cancelAll();
      queue = [];
      final = null;
      lastSeq = -1;
      counters = {};
      plantCounters = {};
      sent = false;
      source = src;
      set({ ...initial(), me: src.me, mode: src.mode });
    }
    unsub?.();
    unsub = src.onUpdate(onUpdate);
  },
  detach() {
    unsub?.();
    unsub = null;
  },
  /** Leave the table: forget the game. */
  reset() {
    director.detach();
    cancelAll();
    source = null;
    queue = [];
    final = null;
    lastSeq = -1;
    set({ ...initial() });
  },
  send(intent: Intent) {
    const s = get();
    if (!source || !s.idle || !s.legal.length) return;
    sent = true;
    set({ legal: [] });
    const seqAtSend = lastSeq;
    const refused = (err: unknown) => {
      // nothing new arrived since: give the buttons back
      if (!sent || lastSeq !== seqAtSend) return;
      sent = false;
      set({ legal: final?.legal ?? [], error: typeof err === 'string' && err ? err : 'Так нельзя' });
      console.warn(err);
    };
    try {
      const r = source.send(intent);
      // online: the server answers; a refusal would otherwise leave the table without buttons
      if (r) r.catch(refused);
    } catch (err) {
      refused(err);
    }
  },
  setSpeed(speed: Speed) {
    try {
      localStorage.setItem(SPEED_KEY, String(speed));
    } catch {
      /* private mode */
    }
    set({ speed });
  },
  /** Catch up at once: log everything left and show the final view. */
  skip() {
    if (!get().playing) return;
    cancelAll();
    const v = final?.view ?? get().view;
    for (const f of queue) {
      if (f.e.e === 'animalPlayed' || f.e.e === 'born') labelNew(f.e.by, f.e.animal, f.view);
      ensurePlantNames(f.view);
      pushLog(f.e, f.view);
    }
    queue = [];
    set({ fx: [] });
    if (v) set({ view: v });
    finish();
  },
  clearError() {
    set({ error: null });
  },
};
