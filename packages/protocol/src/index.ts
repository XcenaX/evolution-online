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
    case 'turnStart': return 2400;
    // extinction: a panel says who dies and why before they go
    case 'phase': return e.phase === 'food' ? 300 : e.phase === 'extinction' ? 2600 : 1000;
    case 'animalPlayed': return 900;
    case 'traitPlayed': return 1100;
    case 'passed': return 450;
    // Continents: three rolls, one per location, in the panel
    case 'foodRolled': return e.banks ? 3200 : 2600;
    case 'food': return 650;
    case 'plantNew': return 700;
    case 'plantPlayed': return 1100;
    case 'plantGrew': return 350;
    case 'plantFood': return 500;
    case 'plantCovers': return 250;
    case 'plantDied': return 900;
    case 'specDropped': return 900;
    case 'cover': return 800;
    case 'plantIgnored': return 900;
    case 'plantAttack': return 2000;
    case 'drugged': return 1100;
    case 'honey': return 1100;
    case 'parasiteFed': return 800;
    case 'anglerPlant': return 1700;
    case 'fatUsed': return 900;
    case 'grazed': return 850;
    case 'hibernated': return 950;
    case 'stolen': return 1100;
    case 'attack': return 2000;
    case 'redirected': return 1700;
    case 'ran': return 2000;
    case 'tailLost': return 1800;
    case 'eaten': return 2000;
    case 'died': return 1100;
    case 'dealt': return 700;
    case 'endTurn': return 200;
    case 'gameOver': return 3000;
    // «Время летать»
    // a centre panel «Засада!» while the predator leaps out of its row
    case 'ambush': return 1700;
    case 'ignored': return 1300;
    // the card flips face up, then the panel «Удильщик!»
    case 'anglerRevealed': return 2400;
    case 'shellHidden': return 1700;
    case 'ink': return 1700;
    case 'shellFreed': return 900;
    case 'shellTaken': return 1100;
    case 'metamorphosed': return 1200;
    case 'specialized': return 900;
    case 'born': return e.last ? 2200 : 1300;
    // «Континенты»
    // the two cubes fly from the animal into its location's bank
    case 'aedificator': return 1100;
    case 'migration': return 1000;
    case 'moved': return 1300;
    case 'pairDropped': return 1100;
    case 'neoplasm': return 1300;
    case 'paralysed': return 1200;
    case 'recombined': return 1500;
    case 'regenerated': return 1300;
  }
}

export const beatsMs = (events: GameEvent[]): number => events.reduce((t, e) => t + eventBeatMs(e), 0);
export * from './net';
