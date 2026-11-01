// Socket protocol between the web client and the room server (socket.io). Only types and tiny helpers live here.
import type { CardSet, Intent, Pid } from '@evo/engine';
import type { GameUpdate } from './index';

export type NetBotKind = 'random' | 'heuristic';

export const MIN_SEATS = 2;
export const MAX_SEATS = 8;
export const ROOM_CODE_LENGTH = 5;
/** No 0/O/1/I: codes are read aloud and typed by hand. */
export const ROOM_CODE_ALPHABET = 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789';
export const MAX_NAME_LENGTH = 20;

/** Upper-case and trim what a person typed; returns null when it cannot be a room code. */
export function normalizeRoomCode(input: unknown): string | null {
  if (typeof input !== 'string') return null;
  const code = input.trim().toUpperCase();
  return new RegExp(`^[${ROOM_CODE_ALPHABET}]{${ROOM_CODE_LENGTH}}$`).test(code) ? code : null;
}

export function cleanName(input: unknown, fallback = 'Игрок'): string {
  const s = typeof input === 'string' ? input.replace(/\s+/g, ' ').trim().slice(0, MAX_NAME_LENGTH) : '';
  return s || fallback;
}

export interface SeatInfo {
  pid: Pid;
  name: string;
  /** null for a human. */
  bot: NetBotKind | null;
  /** A human with at least one open socket (bots are always connected). */
  connected: boolean;
  host: boolean;
  /** A human whose moves a bot plays right now (they timed out; any move of theirs takes control back). */
  auto: boolean;
}

export interface RoomState {
  code: string;
  seats: SeatInfo[];
  started: boolean;
  finished: boolean;
  /** Card sets of the game: picked by the host in the lobby (everybody sees them), fixed at the start. */
  sets: CardSet[];
  /** Short game (half of every kind of card): picked by the host next to the sets. */
  short: boolean;
  /** Gambler mode (12 more Anglerfish, each guarding only itself; «Время летать» always in): picked by the host. */
  gambler: boolean;
  minSeats: number;
  maxSeats: number;
  /** The seat of the viewer (null: a spectator). */
  you: Pid | null;
  /** The viewer is the host. */
  host: boolean;
  spectators: number;
  /** Whose move it is and when the server plays it for them; null for bots, before the start and after the end. */
  turn: { pid: Pid; deadlineAt: number; serverNow: number } | null;
}

export type NetErrorCode =
  | 'bad_request'
  | 'no_room'
  | 'full'
  | 'not_in_room'
  | 'not_host'
  | 'not_started'
  | 'already_started'
  | 'not_enough_players'
  | 'illegal'
  | 'not_your_seat'
  | 'busy'
  | 'too_fast';

export interface NetError {
  code: NetErrorCode;
  message: string;
}

export type Ack<T extends object = object> = ({ ok: true } & T) | ({ ok: false } & NetError);

/** Result of `room:create` and `room:join`. `you` is null for a spectator. */
export interface Joined {
  code: string;
  you: Pid | null;
}

/** Client → server. Every event may carry an ack callback with the matching result. */
export interface C2S {
  'room:create': { name: string; token: string };
  'room:join': { code: string; name: string; token: string };
  'room:leave': Record<string, never>;
  'room:addBot': { kind: NetBotKind };
  /** Host: remove a bot or kick a human before the start. */
  'room:remove': { pid: Pid };
  /** Host, before the start: the card sets of the game (must include 'base'). */
  'room:sets': { sets: CardSet[] };
  /** Host, before the start: a short game (half of every kind of card) or the full deck. */
  'room:short': { short: boolean };
  /** Host, before the start: gambler mode on or off (on adds «Время летать» to the sets). */
  'room:gambler': { gambler: boolean };
  /** `sets` must include 'base'; `sets`, `short` and `gambler` default to what was picked in the lobby. */
  'room:start': { sets?: CardSet[]; short?: boolean; gambler?: boolean };
  /** Host, during a game: a bot takes the place of another human for good (they stay as a spectator). */
  'room:replace': { pid: Pid };
  'game:intent': { intent: Intent };
  /** "I am back": a bot that plays for a timed-out human hands the seat back. */
  'seat:resume': Record<string, never>;
  /** Ask for a full update (frames: []). */
  'game:sync': Record<string, never>;
}

export type C2SName = keyof C2S;

export interface C2SAck {
  'room:create': Ack<Joined>;
  'room:join': Ack<Joined>;
  'room:leave': Ack;
  'room:addBot': Ack;
  'room:remove': Ack;
  'room:sets': Ack;
  'room:short': Ack;
  'room:gambler': Ack;
  'room:start': Ack;
  'room:replace': Ack;
  'game:intent': Ack;
  'seat:resume': Ack;
  'game:sync': Ack;
}

/** Server → client. */
export interface S2C {
  room: RoomState;
  /** The update is built for this very socket's seat (or a spectator): nobody else's hidden cards are in it. */
  game: GameUpdate;
  /** A line for the room's chat strip: timeouts, bots taking over, a new host. */
  notice: { text: string; at: number };
  error: NetError;
}

export type S2CName = keyof S2C;

/** `GET /api/room/:code`. */
export interface RoomPeek {
  exists: boolean;
  started?: boolean;
  finished?: boolean;
  seats?: number;
}
