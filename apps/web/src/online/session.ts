// One browser's connection to the room server: identity (a token kept in localStorage), the room it is in,
// reconnecting to the same seat, and the stream of game updates that `source/online.ts` hands to the table.
import type { CardSet } from '@evo/engine';
import { io, type Socket } from 'socket.io-client';
import type { Intent, Pid } from '@evo/engine';
import {
  normalizeRoomCode,
  type Ack,
  type C2S,
  type C2SAck,
  type C2SName,
  type GameUpdate,
  type Joined,
  type NetBotKind,
  type NetError,
  type RoomPeek,
  type RoomState,
  type S2C,
} from '@evo/protocol';

export type ConnState = 'connecting' | 'online' | 'offline';
export interface Notice {
  text: string;
  at: number;
}

type Listeners = { [K in keyof S2C]: (p: S2C[K]) => void };
type Emitters = { [K in C2SName]: (p: C2S[K], ack?: (r: C2SAck[K]) => void) => void };

// --- small persistent bits (all wrapped: storage may be blocked) -------------------------------------------------

const KEY_TOKEN = 'evo.token';
const KEY_NAME = 'evo.name';
const KEY_ROOM = 'evo.room';

const store = {
  get(k: string): string | null {
    try {
      return localStorage.getItem(k);
    } catch {
      return null;
    }
  },
  set(k: string, v: string | null) {
    try {
      if (v === null) localStorage.removeItem(k);
      else localStorage.setItem(k, v);
    } catch {
      /* private mode: the seat still works until the page is reloaded */
    }
  },
};

let memoryToken: string | null = null;

/** The secret that proves a seat is yours; created once per browser. */
export function playerToken(): string {
  let t = store.get(KEY_TOKEN) ?? memoryToken;
  if (!t) {
    const bytes = crypto.getRandomValues(new Uint8Array(24));
    t = Array.from(bytes, (b) => b.toString(16).padStart(2, '0')).join('');
    memoryToken = t;
    store.set(KEY_TOKEN, t);
  }
  return t;
}

export const savedName = (): string => store.get(KEY_NAME) ?? '';
export const saveName = (name: string) => store.set(KEY_NAME, name);
export const savedRoom = (): string | null => normalizeRoomCode(store.get(KEY_ROOM));
export const forgetRoom = () => store.set(KEY_ROOM, null);

/** The room code from an invite link (`/?room=ABCDE`), if any. */
export function roomFromUrl(): string | null {
  try {
    return normalizeRoomCode(new URLSearchParams(location.search).get('room'));
  } catch {
    return null;
  }
}

/** Keep the address bar in step with the room, so a reload (or a copied address) returns to it. */
export function setUrlRoom(code: string | null) {
  try {
    const url = new URL(location.href);
    if (code) url.searchParams.set('room', code);
    else url.searchParams.delete('room');
    history.replaceState(null, '', url);
  } catch {
    /* no history API: nothing to do */
  }
}

export const inviteLink = (code: string): string => {
  const url = new URL(location.href);
  url.search = '';
  url.hash = '';
  url.searchParams.set('room', code);
  return url.toString();
};

export async function peekRoom(code: string): Promise<RoomPeek> {
  try {
    const base = (import.meta.env.VITE_EVO_SERVER as string | undefined) ?? '';
    const r = await fetch(`${base}/api/room/${code}`, { cache: 'no-store' });
    return (await r.json()) as RoomPeek;
  } catch {
    return { exists: false };
  }
}

// --- session -------------------------------------------------------------------------------------------------------

/** The typed socket cannot express a generic emit with an ack. */
function emit(socket: unknown, ev: string, payload: unknown, ack: (r: unknown) => void) {
  (socket as { emit(ev: string, ...args: unknown[]): void }).emit(ev, payload, ack);
}

export class OnlineSession {
  readonly socket: Socket<Listeners, Emitters>;
  conn: ConnState = 'connecting';
  room: RoomState | null = null;
  notices: Notice[] = [];
  /** Updates not yet handed to the table: the table must see the very first frames (the deal), not only the latest. */
  private buffer: GameUpdate[] = [];
  private handedOver = false;
  private gotGame = false;
  last: GameUpdate | null = null;
  /** What to rejoin after a dropped connection. */
  private wanted: { code: string; name: string } | null = null;
  private closed = false;
  private subs = {
    room: new Set<(r: RoomState | null) => void>(),
    conn: new Set<(c: ConnState) => void>(),
    notice: new Set<(n: Notice) => void>(),
    game: new Set<(u: GameUpdate) => void>(),
    error: new Set<(e: NetError) => void>(),
    kicked: new Set<() => void>(),
    start: new Set<() => void>(),
  };

  constructor() {
    const url = import.meta.env.VITE_EVO_SERVER as string | undefined;
    this.socket = url ? io(url) : io();
    const s = this.socket;
    s.on('connect', () => {
      this.setConn('online');
      if (this.wanted) this.rejoin();
    });
    s.on('disconnect', () => this.setConn('offline'));
    s.on('connect_error', () => this.setConn(s.active ? 'connecting' : 'offline'));
    s.io.on('reconnect_attempt', () => this.setConn('connecting'));
    s.on('room', (r) => {
      this.room = r;
      for (const cb of this.subs.room) cb(r);
    });
    s.on('notice', (n) => {
      this.notices = [...this.notices.slice(-19), n];
      for (const cb of this.subs.notice) cb(n);
    });
    s.on('game', (u) => this.receive(u));
    s.on('error', (e) => {
      if (e.code === 'not_in_room' && this.wanted) {
        // removed by the host
        this.wanted = null;
        forgetRoom();
        this.room = null;
        for (const cb of this.subs.kicked) cb();
      }
      for (const cb of this.subs.error) cb(e);
    });
    if (typeof document !== 'undefined') document.addEventListener('visibilitychange', this.onVisible);
  }

  // --- updates ----------------------------------------------------------------------------------------------

  private receive(u: GameUpdate) {
    const prev = this.last;
    if (prev && u.frames.length > 0) {
      if (u.seq <= prev.seq) return; // a duplicate
      if (u.seq > prev.seq + 1) {
        // an update got lost: ask for the whole picture instead of playing frames on a wrong table
        this.socket.emit('game:sync', {});
        return;
      }
    }
    // a frame-less update is a full resync (join, reconnect, restore): always accepted
    this.last = u;
    if (this.handedOver) for (const cb of this.subs.game) cb(u);
    else this.buffer.push(u);
    if (!this.gotGame) {
      this.gotGame = true;
      for (const cb of this.subs.start) cb();
    }
  }

  /** The table subscribes: it first gets everything it has not seen yet, later subscribers just the latest. */
  subscribeGame(cb: (u: GameUpdate) => void): () => void {
    if (!this.handedOver) {
      this.handedOver = true;
      const pending = this.buffer;
      this.buffer = [];
      this.subs.game.add(cb);
      for (const u of pending) cb(u);
    } else {
      this.subs.game.add(cb);
      if (this.last) cb(this.last);
    }
    return () => this.subs.game.delete(cb);
  }

  // --- subscriptions for the lobby ---------------------------------------------------------------------------

  onRoom(cb: (r: RoomState | null) => void) {
    this.subs.room.add(cb);
    return () => this.subs.room.delete(cb);
  }
  onConn(cb: (c: ConnState) => void) {
    this.subs.conn.add(cb);
    return () => this.subs.conn.delete(cb);
  }
  onNotice(cb: (n: Notice) => void) {
    this.subs.notice.add(cb);
    return () => this.subs.notice.delete(cb);
  }
  onError(cb: (e: NetError) => void) {
    this.subs.error.add(cb);
    return () => this.subs.error.delete(cb);
  }
  onKicked(cb: () => void) {
    this.subs.kicked.add(cb);
    return () => this.subs.kicked.delete(cb);
  }
  /** Fires once, when the first update of a game arrives (also for a seat rejoined mid-game). */
  onGameStart(cb: () => void) {
    if (this.gotGame) {
      cb();
      return () => undefined;
    }
    this.subs.start.add(cb);
    return () => this.subs.start.delete(cb);
  }

  private setConn(c: ConnState) {
    if (this.conn === c) return;
    this.conn = c;
    for (const cb of this.subs.conn) cb(c);
  }

  // --- commands ---------------------------------------------------------------------------------------------

  private call<K extends C2SName>(ev: K, payload: C2S[K]): Promise<C2SAck[K]> {
    return new Promise((resolve) => {
      const fail = { ok: false, code: 'bad_request', message: 'Нет связи с сервером' } as C2SAck[K];
      if (!this.socket.connected) {
        // wait a moment for the connection (a fresh page opens the socket asynchronously)
        const t = setTimeout(() => {
          this.socket.off('connect', go);
          resolve(fail);
        }, 6000);
        const go = () => {
          clearTimeout(t);
          emit(this.socket, ev, payload, (r) => resolve(r as C2SAck[K]));
        };
        this.socket.once('connect', go);
        return;
      }
      emit(this.socket, ev, payload, (r) => resolve(r as C2SAck[K]));
    });
  }

  private remember(r: Ack<Joined>, name: string) {
    if (!r.ok) return;
    this.wanted = { code: r.code, name };
    store.set(KEY_ROOM, r.code);
    setUrlRoom(r.code);
  }

  async create(name: string): Promise<Ack<Joined>> {
    const r = await this.call('room:create', { name, token: playerToken() });
    this.remember(r, name);
    return r;
  }

  async join(code: string, name: string): Promise<Ack<Joined>> {
    const r = await this.call('room:join', { code, name, token: playerToken() });
    this.remember(r, name);
    return r;
  }

  private async rejoin() {
    const w = this.wanted;
    if (!w) return;
    const r = await this.call('room:join', { code: w.code, name: w.name, token: playerToken() });
    if (!r.ok && r.code === 'no_room') {
      // the server forgot the room (restart without a saved file, or it expired)
      this.wanted = null;
      forgetRoom();
      this.room = null;
      for (const cb of this.subs.room) cb(null);
      for (const cb of this.subs.error) cb({ code: r.code, message: 'Комнаты больше нет' });
    }
  }

  /** Leave the room for good (the seat is freed in a lobby) and forget it. */
  async leave() {
    this.wanted = null;
    forgetRoom();
    setUrlRoom(null);
    if (this.socket.connected) await this.call('room:leave', {});
    this.room = null;
  }

  addBot(kind: NetBotKind) {
    return this.call('room:addBot', { kind });
  }
  remove(pid: Pid) {
    return this.call('room:remove', { pid });
  }
  /** Host: the card sets of the game, shown to everybody in the room. */
  setSets(sets: CardSet[]) {
    return this.call('room:sets', { sets });
  }
  /** Host: a short game (half of every kind of card) or the full deck. */
  setShort(short: boolean) {
    return this.call('room:short', { short });
  }
  /** Host: gambler mode on or off (on brings «Время летать» in). */
  setGambler(gambler: boolean) {
    return this.call('room:gambler', { gambler });
  }
  start(sets?: CardSet[]) {
    return this.call('room:start', sets ? { sets } : {});
  }
  replace(pid: Pid) {
    return this.call('room:replace', { pid });
  }
  /** Resolves with the server's answer (a refused move must give the player their buttons back). */
  sendIntent(intent: Intent) {
    return this.call('game:intent', { intent });
  }

  get you(): Pid | null {
    return this.room?.you ?? null;
  }

  private onVisible = () => {
    // coming back to the tab: take the seat back from the auto-player and make sure the picture is current
    if (document.visibilityState !== 'visible' || !this.socket.connected || !this.wanted) return;
    this.socket.emit('seat:resume', {});
  };

  /** Disconnect. The seat stays reserved for this browser's token; a finished game is forgotten. */
  close() {
    if (this.closed) return;
    this.closed = true;
    if (typeof document !== 'undefined') document.removeEventListener('visibilitychange', this.onVisible);
    if (this.room?.finished) {
      forgetRoom();
      setUrlRoom(null);
    }
    this.wanted = null;
    this.socket.close();
    for (const set of Object.values(this.subs)) (set as Set<unknown>).clear();
  }
}
