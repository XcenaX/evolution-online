// All rooms of the server: codes, the 30-minute cleanup and persistence to data/runtime/rooms/*.json.
import { existsSync, mkdirSync, readFileSync, readdirSync, renameSync, rmSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { randomInt } from 'node:crypto';
import { ROOM_CODE_ALPHABET, ROOM_CODE_LENGTH, type RoomPeek } from '@evo/protocol';
import { DEFAULT_TIMING, Room, RoomError, type RoomHooks, type RoomSnapshot, type Timing } from './room.js';

/** What the transport has to do; `changed` (persistence) is the manager's own business. */
export type TransportHooks = Omit<RoomHooks, 'changed'>;

export interface RoomManagerOptions {
  /** Where rooms are saved; null/undefined = nothing is persisted. */
  dir?: string | null;
  timing?: Partial<Timing>;
  maxRooms?: number;
  /** How often rooms are checked for hand-over and removal (ms). */
  sweepMs?: number;
  /** Per-socket flood limit (messages per second). */
  maxEventsPerSecond?: number;
  /** Saved rooms older than this are not restored (ms). */
  maxAgeMs?: number;
}

const SAVE_DELAY_MS = 200;

export class RoomManager {
  readonly rooms = new Map<string, Room>();
  readonly timing: Timing;
  readonly maxEventsPerSecond: number;
  transport: TransportHooks = { room() {}, game() {}, notice() {}, kicked() {} };
  private dirty = new Set<Room>();
  private saveTimer: ReturnType<typeof setTimeout> | undefined;
  private sweepTimer: ReturnType<typeof setInterval> | undefined;
  private hooks: RoomHooks;

  constructor(private opts: RoomManagerOptions = {}) {
    this.timing = { ...DEFAULT_TIMING, ...opts.timing };
    this.maxEventsPerSecond = opts.maxEventsPerSecond ?? 40;
    this.hooks = {
      room: (r) => this.transport.room(r),
      game: (r, f) => this.transport.game(r, f),
      notice: (r, t) => this.transport.notice(r, t),
      kicked: (r, p) => this.transport.kicked(r, p),
      changed: (r) => this.persistSoon(r),
    };
    if (opts.dir) mkdirSync(opts.dir, { recursive: true });
  }

  get(code: string): Room | undefined {
    return this.rooms.get(code);
  }

  create(): Room {
    if (this.rooms.size >= (this.opts.maxRooms ?? 500)) throw new RoomError('busy', 'Сервер переполнен, попробуйте позже');
    let code: string;
    do {
      code = Array.from({ length: ROOM_CODE_LENGTH }, () => ROOM_CODE_ALPHABET[randomInt(ROOM_CODE_ALPHABET.length)]).join('');
    } while (this.rooms.has(code));
    const room = new Room(code, this.hooks, this.timing);
    this.rooms.set(code, room);
    return room;
  }

  peek(code: string): RoomPeek {
    const room = this.rooms.get(code);
    return room ? { exists: true, started: room.started, finished: room.finished, seats: room.seats.length } : { exists: false };
  }

  drop(room: Room) {
    room.dispose();
    this.rooms.delete(room.code);
    this.dirty.delete(room);
    if (this.opts.dir) rmSync(this.file(room.code), { force: true });
  }

  /** Drop rooms nobody has been in for a long time; returns their codes. */
  sweep(now = Date.now()): string[] {
    const gone: string[] = [];
    for (const room of [...this.rooms.values()]) {
      room.tick(now);
      if (room.expired(now)) {
        gone.push(room.code);
        this.drop(room);
      }
    }
    return gone;
  }

  /** Start the periodic sweep. */
  start() {
    if (this.sweepTimer) return;
    this.sweepTimer = setInterval(() => this.sweep(), this.opts.sweepMs ?? 5000);
    this.sweepTimer.unref?.();
  }

  // --- persistence ------------------------------------------------------------------------------------------

  private file = (code: string) => join(this.opts.dir!, `${code}.json`);

  private persistSoon(room: Room) {
    if (!this.opts.dir || !this.rooms.has(room.code)) return;
    this.dirty.add(room);
    if (this.saveTimer) return;
    this.saveTimer = setTimeout(() => this.flush(), SAVE_DELAY_MS);
    this.saveTimer.unref?.();
  }

  /** Write every changed room now (atomically: temp file + rename). */
  flush() {
    clearTimeout(this.saveTimer);
    this.saveTimer = undefined;
    if (!this.opts.dir) return;
    for (const room of this.dirty) {
      if (!this.rooms.has(room.code)) continue;
      const file = this.file(room.code);
      try {
        writeFileSync(`${file}.tmp`, JSON.stringify(room.snapshot()));
        renameSync(`${file}.tmp`, file);
      } catch (e) {
        console.error('cannot save room', room.code, e);
      }
    }
    this.dirty.clear();
  }

  /** Load saved rooms by replaying their intents; returns how many came back. */
  restore(now = Date.now()): number {
    const dir = this.opts.dir;
    if (!dir || !existsSync(dir)) return 0;
    let n = 0;
    for (const name of readdirSync(dir)) {
      if (!name.endsWith('.json')) continue;
      const file = join(dir, name);
      try {
        const snap = JSON.parse(readFileSync(file, 'utf8')) as RoomSnapshot;
        if (now - snap.lastActivity > (this.opts.maxAgeMs ?? 24 * 3600_000)) {
          rmSync(file, { force: true });
          continue;
        }
        if (this.rooms.has(snap.code)) continue;
        this.rooms.set(snap.code, Room.restore(snap, this.hooks, this.timing, now));
        n++;
      } catch (e) {
        console.warn('cannot restore', name, String((e as Error).message ?? e));
        try {
          renameSync(file, `${file}.bad`);
        } catch {
          /* leave it */
        }
      }
    }
    return n;
  }

  /** Save everything and stop all timers. */
  close() {
    clearInterval(this.sweepTimer);
    this.sweepTimer = undefined;
    for (const room of this.rooms.values()) this.dirty.add(room);
    this.flush();
    for (const room of this.rooms.values()) room.dispose();
    this.rooms.clear();
  }
}
