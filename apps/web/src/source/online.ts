// Online game: the server runs the engine; this source only relays intents and the per-player updates.
import type { Intent } from '@evo/engine';
import type { OnlineSession } from '../online/session';
import type { GameSource, SourceStatus } from './types';

/**
 * A `GameSource` over an open `OnlineSession` (the lobby creates the session and hands the source to the table).
 * The server paces bots itself, so `idle()` is a no-op. `me` is empty for a spectator.
 */
export function onlineSource(session: OnlineSession): GameSource {
  return {
    mode: 'online',
    me: session.you ?? '',
    onUpdate: (cb) => session.subscribeGame(cb),
    send: async (intent: Intent) => {
      const r = await session.sendIntent(intent);
      if (!r.ok) throw r.message;
    },
    idle() {},
    close: () => session.close(),
    kick: async (pid) => {
      const r = await session.replace(pid);
      if (!r.ok) throw r.message;
    },
    onStatus(cb) {
      let notice: SourceStatus['notice'] = null;
      const kickable = () => {
        const r = session.room;
        return r?.host && r.started && !r.finished ? r.seats.filter((s) => !s.bot && s.pid !== r.you).map((s) => s.pid) : [];
      };
      const emit = () => cb({ conn: session.conn, turn: session.room?.turn ?? null, notice, code: session.room?.code, kickable: kickable() });
      const offs = [
        session.onRoom(emit),
        session.onConn(emit),
        session.onNotice((n) => {
          notice = n;
          emit();
        }),
      ];
      emit();
      return () => offs.forEach((off) => off());
    },
  };
}
