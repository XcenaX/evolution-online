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
  /** Local: applied at once (throws if illegal). Online: resolves when the server accepted it, rejects with a message. */
  send(intent: Intent): void | Promise<void>;
  /** The director finished playing everything received so far (local bots move only after that). */
  idle(): void;
  close(): void;
  /** Online only: connection, whose clock is running, room notices. The latest state is replayed to a new subscriber. */
  onStatus?(cb: (s: SourceStatus) => void): () => void;
  /** Online, the host: a bot takes the place of this player for good. Rejects with a message. */
  kick?(pid: Pid): Promise<void>;
}

export interface SourceStatus {
  conn: 'connecting' | 'online' | 'offline';
  /** Whose move it is and when the server plays it for them (null: a bot moves or no clock). */
  turn: { pid: Pid; deadlineAt: number; serverNow: number } | null;
  /** The latest room notice («не успел — ход сделал бот»), if any. */
  notice: { text: string; at: number } | null;
  /** The room code (for the «Стол CODE» chip and the invite link). */
  code?: string;
  /** The players the viewer may kick: other humans, for the host of a running game. */
  kickable: Pid[];
}
