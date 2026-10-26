// Table layout helpers: viewport, seat templates for 2…8 players (as in ЭСБМ), player colours.
import { useEffect, useState } from 'react';
import type { PlayerView } from '@evo/engine';

export type Bp = 'phone' | 'tablet' | 'desk';
/** phone < 760 wide (or a low landscape phone), tablet < 1100, desk ≥ 1100. */
export const bpOf = (w: number, h: number): Bp => (w < 760 || h < 500 ? 'phone' : w < 1100 ? 'tablet' : 'desk');

export function useViewport() {
  const read = () => ({ w: window.innerWidth, h: window.innerHeight });
  const [vp, setVp] = useState(read);
  useEffect(() => {
    const on = () => setVp(read());
    window.addEventListener('resize', on);
    return () => window.removeEventListener('resize', on);
  }, []);
  return { ...vp, bp: bpOf(vp.w, vp.h) };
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

export const PLAYER_COLORS = ['#f0b429', '#e8574a', '#4fa3e8', '#9b6be8', '#4fcf84', '#e87ac8', '#3fd0d0', '#d0d04f'];
export const colorOf = (v: PlayerView, pid: string) => PLAYER_COLORS[Math.max(0, v.players.findIndex((p) => p.id === pid)) % PLAYER_COLORS.length];
