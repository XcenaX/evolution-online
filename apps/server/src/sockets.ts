// socket.io transport: validates what clients send, routes it to rooms and pushes each socket its own view.
import type { Server, Socket } from 'socket.io';
import type { Pid } from '@evo/engine';
import { normalizeRoomCode, cleanName, type C2S, type C2SAck, type C2SName, type NetError, type NetErrorCode, type S2C } from '@evo/protocol';
import { Room, RoomError } from './room.js';
import type { RoomManager } from './rooms.js';

interface SocketData {
  code?: string;
  /** Seat of this socket's human in `code` (null: a spectator). */
  pid?: Pid | null;
  hits: number;
  windowStart: number;
}

type ClientToServer = { [K in C2SName]: (payload: C2S[K], ack?: (r: C2SAck[K]) => void) => void };
type ServerToClient = { [K in keyof S2C]: (payload: S2C[K]) => void };
type ESocket = Socket<ClientToServer, ServerToClient, Record<string, never>, SocketData>;
export type EvoServer = Server<ClientToServer, ServerToClient, Record<string, never>, SocketData>;

/** The typed socket cannot express one generic handler for all events. */
interface RawSocket {
  on(event: string, fn: (payload: any, ack?: (r: unknown) => void) => void): void;
}

const validToken = (t: unknown): t is string => typeof t === 'string' && t.length >= 8 && t.length <= 128;

function toNetError(e: unknown): NetError {
  if (e instanceof RoomError) return { code: e.code, message: e.message };
  console.error('socket handler failed', e);
  return { code: 'bad_request' as NetErrorCode, message: 'Что-то пошло не так' };
}

export function attachSockets(io: EvoServer, rooms: RoomManager) {
  /** Sockets of each room, seated or watching. */
  const members = new Map<string, Set<ESocket>>();

  rooms.transport = {
    room(room) {
      for (const s of members.get(room.code) ?? []) s.emit('room', room.roomState(s.data.pid ?? null));
    },
    game(room, frames) {
      for (const s of members.get(room.code) ?? []) {
        const u = room.updateFor(s.data.pid ?? null, frames);
        if (u) s.emit('game', u);
      }
    },
    notice(room, text) {
      const at = Date.now();
      for (const s of members.get(room.code) ?? []) s.emit('notice', { text, at });
    },
    kicked(room, pid) {
      for (const s of [...(members.get(room.code) ?? [])]) {
        if (s.data.pid !== pid) continue;
        if (room.started) {
          // the game goes on without them: they may watch it to the end
          s.data.pid = undefined;
          room.attach(s.id, null);
          const u = room.updateFor(null);
          if (u) s.emit('game', u);
          continue;
        }
        exit(s);
        s.emit('error', { code: 'not_in_room', message: 'Хозяин убрал вас из комнаты' });
      }
    },
  };

  /** Take the socket out of its room (the seat stays reserved for its owner). */
  function exit(s: ESocket) {
    const code = s.data.code;
    if (!code) return;
    s.data.code = undefined;
    s.data.pid = undefined;
    members.get(code)?.delete(s);
    if (members.get(code)?.size === 0) members.delete(code);
    rooms.get(code)?.detach(s.id);
  }

  function enter(s: ESocket, room: Room, token: string, name: unknown) {
    exit(s);
    const pid = room.join(token, cleanName(name));
    s.data.code = room.code;
    s.data.pid = pid;
    let set = members.get(room.code);
    if (!set) members.set(room.code, (set = new Set()));
    set.add(s);
    room.attach(s.id, pid);
    const u = room.updateFor(pid);
    if (u) s.emit('game', u);
    return { code: room.code, you: pid };
  }

  function here(s: ESocket): { room: Room; pid: Pid | null } {
    const room = s.data.code ? rooms.get(s.data.code) : undefined;
    if (!room) throw new RoomError('not_in_room', 'Вы не в комнате');
    return { room, pid: s.data.pid ?? null };
  }

  io.on('connection', (s) => {
    s.data.hits = 0;
    s.data.windowStart = Date.now();

    /** Register a handler: rate limit, run, ack the result; errors go back as an `error` event and a failed ack. */
    const on = <K extends C2SName>(name: K, fn: (p: C2S[K]) => object | void) => {
      (s as unknown as RawSocket).on(name, (payload: C2S[K], ack?: (r: unknown) => void) => {
        try {
          const now = Date.now();
          if (now - s.data.windowStart > 1000) {
            s.data.windowStart = now;
            s.data.hits = 0;
          }
          if (++s.data.hits > rooms.maxEventsPerSecond) throw new RoomError('too_fast', 'Слишком часто');
          if (typeof payload !== 'object' || payload === null) payload = {} as C2S[K];
          const extra = fn(payload) ?? {};
          if (typeof ack === 'function') ack({ ok: true, ...extra });
        } catch (e) {
          const err = toNetError(e);
          s.emit('error', err);
          if (typeof ack === 'function') ack({ ok: false, ...err });
        }
      });
    };

    on('room:create', (p) => {
      if (!validToken(p.token)) throw new RoomError('bad_request', 'Нет токена игрока');
      const room = rooms.create();
      try {
        return enter(s, room, p.token, p.name);
      } catch (e) {
        rooms.drop(room);
        throw e;
      }
    });

    on('room:join', (p) => {
      if (!validToken(p.token)) throw new RoomError('bad_request', 'Нет токена игрока');
      const code = normalizeRoomCode(p.code);
      const room = code ? rooms.get(code) : undefined;
      if (!room) throw new RoomError('no_room', 'Такой комнаты нет — проверьте код');
      return enter(s, room, p.token, p.name);
    });

    on('room:leave', () => {
      const code = s.data.code;
      const room = code ? rooms.get(code) : undefined;
      if (room && !room.started) {
        room.leave(s.data.pid ?? null);
        if (room.humanCount() === 0) {
          for (const m of [...(members.get(room.code) ?? [])]) exit(m);
          rooms.drop(room);
          return;
        }
      }
      exit(s);
    });

    on('room:addBot', (p) => {
      const { room, pid } = here(s);
      room.addBot(pid, p.kind);
    });
    on('room:remove', (p) => {
      const { room, pid } = here(s);
      room.remove(pid, String(p.pid));
    });
    on('room:sets', (p) => {
      const { room, pid } = here(s);
      room.setSets(pid, p?.sets);
    });
    on('room:short', (p) => {
      const { room, pid } = here(s);
      room.setShort(pid, p?.short);
    });
    on('room:gambler', (p) => {
      const { room, pid } = here(s);
      room.setGambler(pid, p?.gambler);
    });
    on('room:start', (p) => {
      const { room, pid } = here(s);
      room.start(pid, p?.sets ?? room.sets, p?.short ?? room.short, p?.gambler ?? room.gambler);
    });
    on('room:replace', (p) => {
      const { room, pid } = here(s);
      room.replace(pid, String(p.pid));
    });
    on('game:intent', (p) => {
      const { room, pid } = here(s);
      room.intent(pid, p.intent);
    });
    on('seat:resume', () => {
      const { room, pid } = here(s);
      room.resume(pid);
    });
    on('game:sync', () => {
      const { room, pid } = here(s);
      s.emit('room', room.roomState(pid));
      const u = room.updateFor(pid);
      if (u) s.emit('game', u);
    });

    s.on('disconnect', () => exit(s));
  });
}
