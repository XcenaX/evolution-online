// Shared between the client and the server: what a game update looks like and how long each event is shown.
import { applyWithFrames, legalActions, viewFor, type Frame, type GameEvent, type GameState, type Intent, type Pid, type PlayerView } from '@evo/engine';

/** One event and the table as this player sees it right after it (views inside frames carry an empty log). */
export interface ViewFrame {
  e: GameEvent;
  view: PlayerView;
}

/** Everything a player needs after any change: the frames to play, the final view and their legal actions. */
export interface GameUpdate {
  /** Monotonic per game; a client that missed one asks for a resync. */
  seq: number;
  frames: ViewFrame[];
  /** Final state for this player (log-less). */
  view: PlayerView;
  /** What this player may do now (empty while it is someone else's move). */
  legal: Intent[];
}

export function framesFor(frames: Frame[], me: Pid | null): ViewFrame[] {
  return frames.map((f) => ({ e: f.e, view: viewFor(f.s, me, { log: false }) }));
}

export function updateFor(seq: number, state: GameState, frames: Frame[], me: Pid | null): GameUpdate {
  return { seq, frames: framesFor(frames, me), view: viewFor(state, me, { log: false }), legal: me ? legalActions(state, me) : [] };
}

/** Apply an intent and build the update for one player — what both the local game and the server do. */
export function step(state: GameState, intent: Intent): { state: GameState; frames: Frame[] } {
  return applyWithFrames(state, intent);
}

/** How long the client shows an event at speed ×1. The server paces bots by the same numbers. */
export function eventBeatMs(e: GameEvent): number {
  switch (e.e) {
    case 'turnStart': return 1600;
    // extinction: the hungry animals are pointed out before they die
    case 'phase': return e.phase === 'food' ? 300 : e.phase === 'extinction' ? 1450 : 1000;
    case 'animalPlayed': return 900;
    case 'traitPlayed': return 1100;
    case 'passed': return 450;
    case 'foodRolled': return 1800;
    case 'food': return 650;
    case 'fatUsed': return 900;
    case 'grazed': return 850;
    case 'hibernated': return 950;
    case 'stolen': return 1100;
    case 'attack': return 1200;
    case 'redirected': return 1100;
    case 'ran': return 1500;
    case 'tailLost': return 1300;
    case 'eaten': return 1400;
    case 'died': return 1100;
    case 'dealt': return 700;
    case 'endTurn': return 200;
    case 'gameOver': return 1500;
  }
}

export const beatsMs = (events: GameEvent[]): number => events.reduce((t, e) => t + eventBeatMs(e), 0);
export * from './net';
