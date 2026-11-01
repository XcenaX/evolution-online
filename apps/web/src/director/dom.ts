// DOM anchors of the table: effects find seats, animals, cards and piles by data attributes.
import type { Cid } from '@evo/engine';

export interface Pt {
  x: number;
  y: number;
}
/** A CSS selector (resolved when the effect mounts) or a fixed point captured earlier. */
export type Target = string | Pt;

const esc = (s: string) => (typeof CSS !== 'undefined' && CSS.escape ? CSS.escape(s) : s);

export const at = {
  animal: (cid: Cid) => `[data-animal="${cid}"]`,
  animalArt: (cid: Cid) => `[data-animal="${cid}"] .a-art`,
  food: (cid: Cid) => `[data-animal="${cid}"] .a-food`,
  fatEmpty: (cid: Cid) => `[data-animal="${cid}"] [data-fat="empty"]`,
  trait: (cid: Cid) => `[data-trait="${cid}"]`,
  hand: (cid: Cid) => `[data-hand-card="${cid}"]`,
  seat: (pid: string) => `[data-seat="${esc(pid)}"]`,
  seatHand: (pid: string) => `[data-seat-hand="${esc(pid)}"]`,
  discard: (pid: string) => `[data-discard="${esc(pid)}"]`,
  animals: (pid: string) => `[data-animals="${esc(pid)}"]`,
  deck: '[data-deck]',
  bank: '[data-bank]',
  bankToken: '[data-bank] .bank-token:last-child',
  /** Continents: the bank of a location and its last cube. */
  bankAt: (loc: string) => `[data-bank-loc="${loc}"]`,
  bankTokenAt: (loc: string) => `[data-bank-loc="${loc}"] .bank-token:last-child`,
  /** Continents: a player's location area. */
  locArea: (pid: string, loc: string) => `[data-loc-area="${esc(pid)}:${loc}"]`,
  /** Regeneration: the trait cards of an eaten animal waiting in its row. */
  remnant: (cid: Cid) => `[data-remnant="${cid}"]`,
  /** «Растения»: a plant on the table, its drawing, its food row and last red token, its shelters; the plant deck. */
  plant: (id: number) => `[data-plant="${id}"]`,
  plantArt: (id: number) => `[data-plant="${id}"] .p-pic`,
  plantFood: (id: number) => `[data-plant="${id}"] .p-food`,
  plantToken: (id: number) => `[data-plant="${id}"] .p-tokens .token:last-child`,
  plantCover: (id: number) => `[data-plant="${id}"] .p-covers`,
  plantDeck: '[data-plant-deck]',
  /** Shell cards waiting in the middle of the table. */
  shells: '[data-shells]',
  // the middle of the table (the centre itself is in the top bar on a computer)
  center: '[data-stage]',
};

/** First matching element that is actually laid out (phones hide some duplicates). */
export function elOf(sel: string): HTMLElement | null {
  const all = document.querySelectorAll<HTMLElement>(sel);
  for (const el of all) {
    const r = el.getBoundingClientRect();
    if (r.width > 0 || r.height > 0) return el;
  }
  return null;
}

export function rectOf(sel: string): DOMRect | null {
  return elOf(sel)?.getBoundingClientRect() ?? null;
}

export function centerOf(sel: string): Pt | null {
  const r = rectOf(sel);
  return r ? { x: r.left + r.width / 2, y: r.top + r.height / 2 } : null;
}

export function screenCenter(): Pt {
  const c = centerOf(at.center);
  return c ?? { x: innerWidth / 2, y: innerHeight * 0.42 };
}

/** Resolve a target now; selectors that match nothing fall back to `fallbacks` in order, then the table centre. */
export function resolve(t: Target, ...fallbacks: Target[]): Pt {
  for (const x of [t, ...fallbacks]) {
    if (typeof x !== 'string') return x;
    const c = centerOf(x);
    if (c) return c;
  }
  return screenCenter();
}

/** Capture a point right now (before the table changes), with fallbacks. */
export const pin = (t: Target, ...fallbacks: Target[]): Pt => resolve(t, ...fallbacks);
