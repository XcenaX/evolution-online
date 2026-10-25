import type { Intent, Pid } from '@evo/engine';
import type { GameUpdate } from '@evo/protocol';

/**
 * Where a game comes from: the local engine with bots, or the online server. The table only ever sees
 * `GameUpdate`s (frames to play + final view + my legal actions) and sends intents back.
 */
export interface GameSource {
  readonly mode: 'local' | 'online';
  readonly me: Pid;
  /** Subscribe to updates; the latest one is replayed to a new subscriber. */
  onUpdate(cb: (u: GameUpdate) => void): () => void;
  send(intent: Intent): void;
  /** The director finished playing everything received so far (local bots move only after that). */
  idle(): void;
  close(): void;
}
