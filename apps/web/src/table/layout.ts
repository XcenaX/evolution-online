// Table layout helpers: viewport, seat templates for 2…8 players (as in ЭСБМ), player colours.
import { useEffect, useState } from 'react';
import { LOCS, type PlayerView } from '@evo/engine';
import { isContinents } from './Banks';
import { rowCards } from './pairs';

/** The narrowest an opponent's animal gets (the short trait names still fit) and the gap between two of them. */
export const MIN_AW = 86;
export const CARD_GAP = 8;
/** A seat's plate on top of its animals, at its narrowest. */
export const MIN_PLATE = 150;
/** The table is scaled down no further than this. */
export const MIN_ZOOM = 0.75;
/** From this height of the board (px) there is room for three rows of opponents... */
const TALL_BOARD = 950;
/** ...and, with cards at their narrowest, from this height (at the zoom of the table) when two rows cannot hold them. */
const CROWDED_BOARD = 760;

export type Bp = 'phone' | 'tablet' | 'desk';
/** phone < 760 wide (or a low landscape phone), tablet < 1100, desk ≥ 1100. */
export const bpOf = (w: number, h: number): Bp => (w < 760 || h < 500 ? 'phone' : w < 1100 ? 'tablet' : 'desk');

/** A phone on its side. It stays a phone (taps, zooms) with a table of its own. */
export const isLand = (w: number, h: number) => h < 500 && w > h;

export function useViewport() {
  const read = () => ({ w: window.innerWidth, h: window.innerHeight });
  const [vp, setVp] = useState(read);
  useEffect(() => {
    const on = () => setVp(read());
    window.addEventListener('resize', on);
    return () => window.removeEventListener('resize', on);
  }, []);
  return { ...vp, bp: bpOf(vp.w, vp.h), land: isLand(vp.w, vp.h) };
}

/**
 * How many opponents sit on the left side, along the top and on the right side. Opponents go clockwise from my
 * left neighbour: up the left side, along the top, down the right side.
 */
export const SEAT_TEMPLATES: Record<number, { L: number; T: number; R: number }> = {
  2: { L: 0, T: 1, R: 0 },
  3: { L: 0, T: 2, R: 0 },
  4: { L: 1, T: 1, R: 1 },
  5: { L: 1, T: 2, R: 1 },
  6: { L: 1, T: 3, R: 1 },
  7: { L: 2, T: 2, R: 2 },
  8: { L: 2, T: 3, R: 2 },
};

/** Opponents in seat order starting from my left neighbour (the next seat). */
export function opponentsOf(v: PlayerView): string[] {
  const ids = v.players.map((p) => p.id);
  const me = v.me ? ids.indexOf(v.me) : -1;
  if (me < 0) return ids;
  return [...ids.slice(me + 1), ...ids.slice(0, me)];
}

export function seatSides(opps: string[], bp: Bp): { left: string[]; top: string[]; right: string[] } {
  // up to 4 players everybody sits along the top; the sides fill from 5 players on
  if (bp === 'phone' || opps.length < 4) return { left: [], top: opps, right: [] };
  const t = SEAT_TEMPLATES[Math.min(8, Math.max(2, opps.length + 1))];
  const left = opps.slice(0, t.L).reverse(); // bottom to top
  const top = opps.slice(t.L, t.L + t.T);
  const right = opps.slice(t.L + t.T);
  return { left, top, right };
}

/**
 * The rows of opponents: one along the top; from 5 players the seats that used to stand at the sides make a second
 * row in the middle of the table (clockwise: the left ones first, then the right ones). `three`: three rows in seat
 * order instead, 2-3 seats in each.
 */
export function seatRowsOf(opps: string[], bp: Bp, three: boolean): string[][] {
  if (three) {
    const cut1 = Math.ceil(opps.length / 3);
    const cut2 = cut1 + Math.ceil((opps.length - cut1) / 2);
    return [opps.slice(0, cut1), opps.slice(cut1, cut2), opps.slice(cut2)];
  }
  const sides = seatSides(opps, bp);
  const mid = bp === 'phone' ? [] : [...sides.left.slice().reverse(), ...sides.right];
  return mid.length ? [sides.top, mid] : [sides.top];
}

/**
 * Continents: what a zone adds to the width of its cards: the padding of the three location areas, the gaps between
 * them and a narrow slot for each empty one.
 */
export function locExtra(v: PlayerView, pid: string, emptyW: number, gap: number) {
  if (!isContinents(v)) return 0;
  return 3 * 12 + 2 * gap + LOCS.filter((l) => rowCards(v, pid, l) === 0).length * emptyW;
}

/** Gaps between a seat's cards (Continents: the location areas stand apart, so one less in each). */
function cardGaps(v: PlayerView, pid: string) {
  const lines = isContinents(v) ? LOCS.filter((l) => rowCards(v, pid, l) > 0).length : 1;
  return Math.max(0, rowCards(v, pid) - lines);
}

/** A seat's width at card width `w` and gap `gap`: its cards and its location areas. */
export function seatSpan(v: PlayerView, pid: string, w: number, gap = CARD_GAP) {
  const cards = isContinents(v) ? rowCards(v, pid) : Math.max(1, rowCards(v, pid));
  return cards * w + cardGaps(v, pid) * gap + locExtra(v, pid, 64, 6);
}

/**
 * How the board takes a crowded table. A row that does not fit at the narrowest cards is laid out wider and the whole
 * table scaled down to the board (`scale`): the layout depends only on the cards and the board, never on the measured
 * zoom. Two rows stay while their cards fit that way; else, with the height for it, three rows.
 */
export function boardPlan(v: PlayerView, bp: Bp, boardW: number, avail: number) {
  if (bp === 'phone') return { scale: 1, three: false };
  const opps = opponentsOf(v);
  const fits = (rows: string[][]) =>
    boardW / Math.max(...rows.map((pids) => pids.reduce((m, pid) => m + Math.max(MIN_PLATE, seatSpan(v, pid, MIN_AW)), 34 + 14 * Math.max(0, pids.length - 1))));
  const two = seatRowsOf(opps, bp, false);
  const three = seatRowsOf(opps, bp, true);
  const useThree = v.players.length >= 6 && (avail >= TALL_BOARD || (fits(two) < MIN_ZOOM && avail / MIN_ZOOM >= CROWDED_BOARD));
  const raw = Math.min(fits(useThree ? three : two), useThree ? avail / CROWDED_BOARD : 1);
  // (in steps: one more animal does not rescale the table)
  return { scale: Math.max(MIN_ZOOM, Math.min(1, Math.floor(raw * 20) / 20)), three: useThree };
}

export const PLAYER_COLORS = ['#f0b429', '#e8574a', '#4fa3e8', '#9b6be8', '#4fcf84', '#e87ac8', '#3fd0d0', '#d0d04f'];
export const colorOf = (v: PlayerView, pid: string) => PLAYER_COLORS[Math.max(0, v.players.findIndex((p) => p.id === pid)) % PLAYER_COLORS.length];
