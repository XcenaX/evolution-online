// One room: seats, the authoritative game and everything that moves it (humans, bots, timers). No sockets in here —
// the transport (sockets.ts) is told what to push through `RoomHooks`.
import { createHash, randomInt } from 'node:crypto';
import {
  SETS,
  type CardSet,
  IllegalIntent,
  applyWithFrames,
  createGame,
  createGameWithFrames,
  intentKey,
  apply,
  legalActions,
  type Frame,
  type GameState,
  type Intent,
  type NewGameOptions,
  type Pid,
} from '@evo/engine';
import { BOTS, actor, botRand } from '@evo/bots';
import {
  MAX_SEATS,
  MIN_SEATS,
  beatsMs,
  cleanName,
  updateFor,
  type GameUpdate,
  type NetBotKind,
  type NetErrorCode,
  type RoomState,
  type SeatInfo,
} from '@evo/protocol';

export class RoomError extends Error {
  constructor(
    readonly code: NetErrorCode,
    message: string,
  ) {
    super(message);
  }
}

export interface Timing {
  /** Multiplier of the animation time bots wait for (0 = do not wait; tests). */
  beatScale: number;
  thinkMinMs: number;
  thinkMaxMs: number;
  /** A human's move / defence decision before the server plays it for them. */
  turnMs: number;
  defenseMs: number;
  /** The same for a human with no open socket. */
  awayTurnMs: number;
  awayDefenseMs: number;
  /** Consecutive timeouts after which a bot keeps playing for the human until they come back. */
  autoAfter: number;
  /** A host gone this long hands the room to another connected human. */
  hostAwayMs: number;
  /** A room nobody is connected to is dropped after this. */
  emptyRoomMs: number;
}

export const DEFAULT_TIMING: Timing = {
  beatScale: 1,
  thinkMinMs: 500,
  thinkMaxMs: 1100,
  turnMs: 90_000,
  defenseMs: 30_000,
  awayTurnMs: 45_000,
  awayDefenseMs: 15_000,
  autoAfter: 2,
  hostAwayMs: 30_000,
  emptyRoomMs: 30 * 60_000,
};

export interface RoomHooks {
  /** Room state changed: push it to everybody in the room. */
  room(room: Room): void;
  /** The game moved on: push each member their own update built from these (full-state) frames. */
  game(room: Room, frames: Frame[]): void;
  notice(room: Room, text: string): void;
  /** Something worth saving changed. */
  changed(room: Room): void;
  /** A human seat was taken by the host: drop that player's sockets from a lobby, make them spectators of a game. */
  kicked(room: Room, pid: Pid): void;
}

export interface Seat {
  pid: Pid;
  name: string;
  bot: NetBotKind | null;
  tokenHash: string | null;
  /** Consecutive timeouts without a move of the player. */
  timeouts: number;
  /** A bot plays for this human until they come back. */
  auto: boolean;
  /** A bot finishes the chain of moves the human timed out in. */
  runAuto: boolean;
  /** When the last socket of this human went away (null while connected). */
  goneAt: number | null;
}

export interface RoomSnapshot {
  v: 1;
  code: string;
  createdAt: number;
  lastActivity: number;
  seed: number;
  /** Absent in older saves: base set only. */
  sets?: CardSet[];
  /** Absent in older saves: the full deck. */
  short?: boolean;
  /** Absent in older saves: no gambler mode. */
  gambler?: boolean;
  hostPid: Pid | null;
  nextPid: number;
  started: boolean;
  seats: { pid: Pid; name: string; bot: NetBotKind | null; tokenHash: string | null }[];
  intents: Intent[];
}

export const hashToken = (token: string): string => createHash('sha256').update(token).digest('hex');

export class Room {
  readonly code: string;
  readonly createdAt: number;
  lastActivity: number;
  seats: Seat[] = [];
  hostPid: Pid | null = null;
  started = false;
  finished = false;
  seed = 0;
  sets: CardSet[] = ['base'];
  short = false;
  gambler = false;
  state: GameState | null = null;
  intents: Intent[] = [];
  /** Number of intents applied; clients detect a missed update by a gap in it. */
  seq = 0;
  private nextPid = 1;
  /** socket id → seat of the human on that socket (null: a spectator). */
  private conns = new Map<string, Pid | null>();
  private emptySince: number | null;
  private timer: ReturnType<typeof setTimeout> | undefined;
  /** When the current mover's clock starts (after the animation of what just happened). */
  private turnStartAt = 0;
  private turn: RoomState['turn'] = null;
  private rand: () => number;

  constructor(
    code: string,
    private hooks: RoomHooks,
    readonly timing: Timing = DEFAULT_TIMING,
    now = Date.now(),
  ) {
    this.code = code;
    this.createdAt = this.lastActivity = now;
    this.emptySince = now;
    this.rand = botRand((now ^ 0x5bd1e995) | 0);
  }

  // --- persistence ------------------------------------------------------------------------------------------

  snapshot(): RoomSnapshot {
    return {
      v: 1,
      code: this.code,
      createdAt: this.createdAt,
      lastActivity: this.lastActivity,
      seed: this.seed,
      sets: this.sets,
      ...(this.short ? { short: true } : {}),
      ...(this.gambler ? { gambler: true } : {}),
      hostPid: this.hostPid,
      nextPid: this.nextPid,
      started: this.started,
      seats: this.seats.map((s) => ({ pid: s.pid, name: s.name, bot: s.bot, tokenHash: s.tokenHash })),
      intents: this.intents,
    };
  }

  /** Rebuild a room by replaying its intents. Throws when the snapshot no longer replays (the caller drops it). */
  static restore(snap: RoomSnapshot, hooks: RoomHooks, timing: Timing = DEFAULT_TIMING, now = Date.now()): Room {
    if (snap.v !== 1) throw new Error(`unknown snapshot version ${snap.v}`);
    const room = new Room(snap.code, hooks, timing, now);
    Object.assign(room, { lastActivity: snap.lastActivity, hostPid: snap.hostPid, nextPid: snap.nextPid, seed: snap.seed, sets: snap.sets ?? ['base'], short: !!snap.short, gambler: !!snap.gambler });
    room.seats = snap.seats.map((s) => ({ ...s, timeouts: 0, auto: false, runAuto: false, goneAt: s.bot ? null : now }));
    if (snap.started) {
      let state = createGame(room.gameOptions());
      for (const i of snap.intents) state = apply(state, i);
      room.state = state;
      room.intents = [...snap.intents];
      room.seq = snap.intents.length;
      room.started = true;
      room.finished = state.phase === 'gameOver';
      room.turnStartAt = now;
    }
    return room;
  }

  private gameOptions(): NewGameOptions {
    return {
      seed: this.seed,
      sets: this.sets,
      short: this.short,
      gambler: this.gambler,
      players: this.seats.map((s) => ({ id: s.pid, name: s.name, isBot: s.bot !== null })),
    };
  }

  // --- seats ------------------------------------------------------------------------------------------------

  seat(pid: Pid | null): Seat | undefined {
    return pid ? this.seats.find((s) => s.pid === pid) : undefined;
  }

  private humans = () => this.seats.filter((s) => !s.bot);
  humanCount = () => this.humans().length;
  presence = () => this.conns.size;
  isConnected = (pid: Pid) => [...this.conns.values()].includes(pid);

  private say(text: string) {
    this.hooks.notice(this, text);
  }

  private touch() {
    this.lastActivity = Date.now();
    this.hooks.changed(this);
  }

  /** Seat a visitor: their own seat when the token is known, a new seat in a lobby, otherwise a spectator. */
  join(token: string, name: string): Pid | null {
    const h = hashToken(token);
    const mine = this.seats.find((s) => s.tokenHash === h);
    if (mine) {
      if (!this.started) mine.name = cleanName(name, mine.name);
      return mine.pid;
    }
    if (this.started) return null;
    if (this.seats.length >= MAX_SEATS) throw new RoomError('full', 'Все места заняты');
    const seat: Seat = { pid: `p${this.nextPid++}`, name: cleanName(name), bot: null, tokenHash: h, timeouts: 0, auto: false, runAuto: false, goneAt: null };
    this.seats.push(seat);
    if (!this.hostPid) this.hostPid = seat.pid;
    this.touch();
    return seat.pid;
  }

  attach(connId: string, pid: Pid | null) {
    this.conns.set(connId, pid);
    this.emptySince = null;
    const seat = this.seat(pid);
    if (seat) {
      seat.goneAt = null;
      // someone is back at the seat: give them the moves again
      seat.auto = false;
      seat.timeouts = 0;
    }
    // schedule first: the room state sent next carries the clock that starts now
    if (this.started) this.schedule();
    this.hooks.room(this);
  }

  detach(connId: string) {
    if (!this.conns.has(connId)) return;
    const pid = this.conns.get(connId) ?? null;
    this.conns.delete(connId);
    if (this.conns.size === 0) this.emptySince = Date.now();
    const seat = this.seat(pid);
    if (seat && !this.isConnected(seat.pid)) seat.goneAt = Date.now();
    if (this.started) this.schedule();
    this.hooks.room(this);
  }

  private requireHost(by: Pid | null) {
    if (!by || by !== this.hostPid) throw new RoomError('not_host', 'Это может только хозяин комнаты');
  }

  private requireLobby() {
    if (this.started) throw new RoomError('already_started', 'Игра уже идёт');
  }

  addBot(by: Pid | null, kind: NetBotKind) {
    this.requireHost(by);
    this.requireLobby();
    if (kind !== 'random' && kind !== 'heuristic') throw new RoomError('bad_request', 'Неизвестный бот');
    if (this.seats.length >= MAX_SEATS) throw new RoomError('full', 'Все места заняты');
    const used = new Set(this.seats.filter((s) => s.bot).map((s) => s.name));
    let n = 1;
    while (used.has(`Бот ${n}`)) n++;
    this.seats.push({ pid: `p${this.nextPid++}`, name: `Бот ${n}`, bot: kind, tokenHash: null, timeouts: 0, auto: false, runAuto: false, goneAt: null });
    this.touch();
    this.hooks.room(this);
  }

  /** Host removes a bot or a human from the lobby. */
  remove(by: Pid | null, pid: Pid) {
    this.requireHost(by);
    this.requireLobby();
    if (pid === by) throw new RoomError('bad_request', 'Себя можно только покинуть комнату');
    const seat = this.seat(pid);
    if (!seat) throw new RoomError('bad_request', 'Нет такого места');
    this.seats = this.seats.filter((s) => s !== seat);
    this.touch();
    if (!seat.bot) this.hooks.kicked(this, pid);
    this.hooks.room(this);
  }

  /** A human leaves the lobby for good (after the start the seat stays theirs). */
  leave(pid: Pid | null) {
    if (this.started || !pid) return;
    const seat = this.seat(pid);
    if (!seat) return;
    this.seats = this.seats.filter((s) => s !== seat);
    if (this.hostPid === pid) this.electHost();
    this.touch();
    this.hooks.room(this);
  }

  /** Host: a bot takes the place of another human for good, whether they are connected or not. */
  replace(by: Pid | null, pid: Pid) {
    this.requireHost(by);
    if (!this.started) throw new RoomError('not_started', 'Игра ещё не началась');
    if (pid === by) throw new RoomError('bad_request', 'Своё место отдать нельзя');
    const seat = this.seat(pid);
    if (!seat || seat.bot) throw new RoomError('bad_request', 'Нет такого игрока');
    this.becomeBot(seat);
  }

  private becomeBot(seat: Seat) {
    seat.bot = 'heuristic';
    seat.tokenHash = null;
    seat.auto = seat.runAuto = false;
    seat.goneAt = null;
    // the same flag a restored game gets from its seats
    this.state = this.state && { ...this.state, players: this.state.players.map((p) => (p.id === seat.pid ? { ...p, isBot: true } : p)) };
    this.say(`${seat.name} выходит из игры — дальше играет бот`);
    this.touch();
    this.hooks.kicked(this, seat.pid);
    this.schedule();
    this.hooks.room(this);
  }

  private electHost() {
    const next = this.humans().find((s) => this.isConnected(s.pid)) ?? this.humans()[0];
    if (!next || next.pid === this.hostPid) return;
    this.hostPid = next.pid;
    this.say(`${next.name} теперь хозяин комнаты`);
  }

  /** Periodic housekeeping: a host who left hands the room over. */
  tick(now = Date.now()) {
    const host = this.seat(this.hostPid);
    if (host && !host.bot && host.goneAt !== null && now - host.goneAt > this.timing.hostAwayMs) {
      const other = this.humans().find((s) => s.pid !== host.pid && this.isConnected(s.pid));
      if (other) {
        this.hostPid = other.pid;
        this.say(`${other.name} теперь хозяин комнаты`);
        this.hooks.room(this);
        this.hooks.changed(this);
      }
    }
  }

  expired(now = Date.now()): boolean {
    return this.emptySince !== null && now - this.emptySince > this.timing.emptyRoomMs;
  }

  // --- game -------------------------------------------------------------------------------------------------

  /** Card sets from a client: known ones only, the base set among them. */
  private parseSets(sets: unknown): CardSet[] {
    const known = Object.keys(SETS);
    if (!Array.isArray(sets) || !sets.includes('base') || sets.some((x) => !known.includes(x)))
      throw new RoomError('bad_request', 'Неизвестный набор карт');
    return [...new Set(sets as CardSet[])];
  }

  /** The gambler plays with the Anglerfish of «Время летать»: that part stays in while the mode is on. */
  private withGamblerSets(sets: CardSet[]): CardSet[] {
    return this.gambler && !sets.includes('fly') ? [...sets, 'fly'] : sets;
  }

  /** Host picks the card sets in the lobby: everybody in the room sees them before the start. */
  setSets(by: Pid | null, sets: unknown) {
    this.requireHost(by);
    this.requireLobby();
    this.sets = this.withGamblerSets(this.parseSets(sets));
    this.touch();
    this.hooks.room(this);
  }

  /** Host picks a short game (half of every kind of card) or the full deck, in the lobby. */
  setShort(by: Pid | null, short: unknown) {
    this.requireHost(by);
    this.requireLobby();
    this.short = this.parseFlag(short);
    this.touch();
    this.hooks.room(this);
  }

  /** Host turns gambler mode on or off, in the lobby. */
  setGambler(by: Pid | null, gambler: unknown) {
    this.requireHost(by);
    this.requireLobby();
    this.gambler = this.parseFlag(gambler);
    this.sets = this.withGamblerSets(this.sets);
    this.touch();
    this.hooks.room(this);
  }

  private parseFlag(v: unknown): boolean {
    if (typeof v !== 'boolean') throw new RoomError('bad_request', 'Непонятная настройка партии');
    return v;
  }

  start(by: Pid | null, sets: unknown = this.sets, short: unknown = this.short, gambler: unknown = this.gambler) {
    this.requireHost(by);
    this.requireLobby();
    this.short = this.parseFlag(short);
    this.gambler = this.parseFlag(gambler);
    this.sets = this.withGamblerSets(this.parseSets(sets));
    if (this.seats.length < MIN_SEATS) throw new RoomError('not_enough_players', `Нужно хотя бы ${MIN_SEATS} игрока`);
    this.seed = randomInt(1, 2 ** 31 - 1);
    const { state, frames } = createGameWithFrames(this.gameOptions());
    this.state = state;
    this.intents = [];
    this.seq = 0;
    this.started = true;
    this.finished = false;
    this.afterStep(frames);
  }

  /** Human move. Throws RoomError('illegal') for anything the engine does not allow right now. */
  intent(pid: Pid | null, intent: unknown) {
    const seat = this.seat(pid);
    if (!this.state) throw new RoomError('not_started', 'Игра ещё не началась');
    if (!seat || seat.bot) throw new RoomError('not_your_seat', 'У вас нет места за столом');
    if (typeof intent !== 'object' || intent === null || (intent as Intent).by !== pid) throw new RoomError('illegal', 'Это не ваш ход');
    this.step(intent as Intent, seat);
  }

  /** Apply one intent; `by` is the human seat that made it (a bot's or the server's move passes none). */
  private step(intent: Intent, by?: Seat) {
    if (!this.state) return;
    let r: { state: GameState; frames: Frame[] };
    try {
      r = applyWithFrames(this.state, intent);
    } catch (e) {
      if (!(e instanceof IllegalIntent)) console.warn('room', this.code, 'engine error on intent', intent, e);
      throw new RoomError('illegal', 'Так сейчас нельзя');
    }
    this.state = r.state;
    if (by) by.timeouts = 0;
    if (by) by.auto = by.runAuto = false;
    this.intents.push(intent);
    this.seq = this.intents.length;
    this.afterStep(r.frames);
  }

  private afterStep(frames: Frame[]) {
    const s = this.state!;
    this.turnStartAt = Date.now() + beatsMs(frames.map((f) => f.e)) * this.timing.beatScale;
    // a human's `runAuto` lasts while the same human keeps being the mover
    const who = actor(s);
    for (const seat of this.seats) if (seat.runAuto && seat.pid !== who) seat.runAuto = false;
    if (s.phase === 'gameOver') this.finished = true;
    this.touch();
    this.hooks.game(this, frames);
    this.schedule();
    this.hooks.room(this);
  }

  /** Decide who moves next and arm the timer: a bot after a short think, a human against the clock. */
  private schedule() {
    clearTimeout(this.timer);
    this.timer = undefined;
    this.turn = null;
    const s = this.state;
    if (!s || s.phase === 'gameOver') return;
    // nobody is watching: the game waits for the first person to come back
    if (this.presence() === 0) return;
    const who = actor(s);
    const seat = this.seat(who);
    if (!who || !seat) return;
    const now = Date.now();
    if (seat.bot || seat.auto || seat.runAuto) {
      const t = this.timing;
      const think = t.thinkMinMs + this.rand() * Math.max(0, t.thinkMaxMs - t.thinkMinMs);
      this.timer = setTimeout(() => this.botMove(who), Math.max(0, this.turnStartAt - now) + think);
    } else {
      const defending = !!s.pending;
      const away = !this.isConnected(who);
      const t = this.timing;
      const limit = defending ? (away ? t.awayDefenseMs : t.defenseMs) : away ? t.awayTurnMs : t.turnMs;
      const at = this.turnStartAt + limit;
      this.turn = { pid: who, deadlineAt: at, serverNow: now };
      this.timer = setTimeout(() => this.timeout(who), Math.max(0, at - now));
    }
    this.timer?.unref?.();
  }

  private botChoice(who: Pid): Intent {
    const s = this.state!;
    const seat = this.seat(who)!;
    const bot = BOTS[seat.bot ?? 'heuristic'];
    const pick = bot.choose(s, who, this.rand);
    const acts = legalActions(s, who);
    if (acts.some((l) => intentKey(l) === intentKey(pick))) return pick;
    // a bot must never stall a table: fall back to any legal move
    return acts.find((a) => a.t !== 'pass' && a.t !== 'endTurn') ?? acts[0];
  }

  private botMove(who: Pid) {
    if (!this.state || actor(this.state) !== who) return this.schedule();
    try {
      this.step(this.botChoice(who));
    } catch (e) {
      console.error('room', this.code, 'bot move failed', e);
    }
  }

  private timeout(who: Pid) {
    const s = this.state;
    const seat = this.seat(who);
    if (!s || !seat || actor(s) !== who) return this.schedule();
    seat.timeouts++;
    if (seat.timeouts >= this.timing.autoAfter) {
      seat.auto = true;
      this.say(`${seat.name} отошёл — за него играет бот, пока не вернётся`);
    } else {
      seat.runAuto = true;
      this.say(`${seat.name} не успел — ход сделал бот`);
    }
    try {
      this.step(this.botChoice(who));
    } catch (e) {
      console.error('room', this.code, 'auto move failed', e);
    }
  }

  /** The human is back (focus, reconnect): they play their own moves again. */
  resume(pid: Pid | null) {
    const seat = this.seat(pid);
    if (!seat || seat.bot || (!seat.auto && !seat.runAuto && seat.timeouts === 0)) return;
    seat.auto = seat.runAuto = false;
    seat.timeouts = 0;
    this.schedule();
    this.hooks.room(this);
  }

  // --- what clients see -------------------------------------------------------------------------------------

  roomState(viewer: Pid | null): RoomState {
    const seats: SeatInfo[] = this.seats.map((s) => ({
      pid: s.pid,
      name: s.name,
      bot: s.bot,
      connected: s.bot ? true : this.isConnected(s.pid),
      host: s.pid === this.hostPid,
      auto: s.auto || s.runAuto,
    }));
    return {
      code: this.code,
      seats,
      started: this.started,
      finished: this.finished,
      sets: this.sets,
      short: this.short,
      gambler: this.gambler,
      minSeats: MIN_SEATS,
      maxSeats: MAX_SEATS,
      you: viewer && this.seat(viewer) ? viewer : null,
      host: !!viewer && viewer === this.hostPid,
      spectators: [...this.conns.values()].filter((p) => p === null).length,
      turn: this.turn ? { ...this.turn, serverNow: Date.now() } : null,
    };
  }

  /** The update for one viewer; `frames` are the full-state frames of what just happened ([] = a plain resync). */
  updateFor(viewer: Pid | null, frames: Frame[] = []): GameUpdate | null {
    if (!this.state) return null;
    return updateFor(this.seq, this.state, frames, this.seat(viewer) ? viewer : null);
  }

  dispose() {
    clearTimeout(this.timer);
    this.timer = undefined;
    this.conns.clear();
  }
}
