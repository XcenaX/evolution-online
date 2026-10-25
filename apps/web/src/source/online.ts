// Online game: the server runs the engine; this source only relays intents and the per-player updates.
import type { Intent } from '@evo/engine';
import type { OnlineSession } from '../online/session';
import type { GameSource } from './types';

/**
 * A `GameSource` over an open `OnlineSession` (the lobby creates the session and hands the source to the table).
 * The server paces bots itself, so `idle()` is a no-op. `me` is empty for a spectator.
 */
export function onlineSource(session: OnlineSession): GameSource {
  return {
    mode: 'online',
    me: session.you ?? '',
    onUpdate: (cb) => session.subscribeGame(cb),
    send: (intent: Intent) => session.sendIntent(intent),
    idle() {},
    close: () => session.close(),
  };
}
