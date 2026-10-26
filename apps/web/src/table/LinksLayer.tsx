// Pair traits: a connector between the two pair strips (drawn under the cards, so it shows in the gaps between
// them), and the arrow of an attack waiting for a defence (over everything).
import { useEffect, useState } from 'react';
import type { PlayerView } from '@evo/engine';
import { TRAIT_COLOR } from '../art/traits';
import { ArrowPath } from '../director/FxLayer';
import { at, elOf, rectOf } from '../director/dom';

interface Arc {
  key: string;
  d: string;
  color: string;
  dashed: boolean;
}

const stripOf = (animal: number, link: number) => `[data-animal="${animal}"] [data-link="${link}"]`;

/**
 * Two linked animals side by side in a row: like the pair card lying between two animals in the box, the left
 * header stretches from the middle of one card to the middle of the other and the right one steps aside (CSS on
 * `data-bridge`). Returns whether the link is bridged (then it needs no connector).
 */
function bridge(a: number, b: number, link: number): boolean {
  const sa = elOf(stripOf(a, link));
  const sb = elOf(stripOf(b, link));
  const ca = elOf(`${at.animal(a)} .a-art`);
  const cb = elOf(`${at.animal(b)} .a-art`);
  if (!sa || !sb || !ca || !cb) return false;
  const ra = ca.getBoundingClientRect();
  const rb = cb.getBoundingClientRect();
  const [from, to, r1, r2] = ra.left <= rb.left ? [sa, sb, ra, rb] : [sb, sa, rb, ra];
  const gap = r2.left - r1.right;
  const animal = from.closest<HTMLElement>('[data-animal]');
  // the board may be scaled (CSS zoom): px set in style are unscaled
  const z = animal ? r1.width / (parseFloat(getComputedStyle(animal).width) || r1.width) : 1;
  const ok = gap >= 0 && gap < 48 * z && Math.abs(r1.bottom - r2.bottom) < 7 && Math.abs(r1.width - r2.width) < 2 && Math.abs(sa.getBoundingClientRect().top - sb.getBoundingClientRect().top) < 7;
  for (const [el, role] of [[from, 'from'], [to, 'to']] as const) {
    if (ok) {
      if (el.dataset.bridge !== role) el.dataset.bridge = role;
    } else if (el.dataset.bridge) delete el.dataset.bridge;
  }
  if (ok) from.style.setProperty('--bridge-gap', `${Math.round(gap / z)}px`);
  return ok;
}

export function PairLinks({ view }: { view: PlayerView }) {
  const [arcs, setArcs] = useState<Arc[]>([]);
  useEffect(() => {
    let raf = 0;
    let lastKey: string | null = null;
    const tick = () => {
      const out: Arc[] = [];
      for (const l of view.links) {
        const ra = rectOf(stripOf(l.a, l.id));
        const rb = rectOf(stripOf(l.b, l.id));
        if (!ra || !rb) continue;
        if (bridge(l.a, l.b, l.id)) continue;
        const [r1, r2] = ra.left <= rb.left ? [ra, rb] : [rb, ra];
        const y1 = r1.top + r1.height / 2;
        const y2 = r2.top + r2.height / 2;
        let d: string;
        if (r2.left >= r1.right - 2 && Math.abs(y1 - y2) < 60) {
          // side by side: from the right edge of one strip to the left edge of the other, sagging a little
          const x1 = r1.right - 6;
          const x2 = r2.left + 6;
          const sag = Math.min(26, (x2 - x1) * 0.08);
          d = `M${x1},${y1} C${x1 + 30},${y1 + sag} ${x2 - 30},${y2 + sag} ${x2},${y2}`;
        } else {
          // elsewhere (another row, a side seat): a curve between the strip centres
          const x1 = r1.left + r1.width / 2;
          const x2 = r2.left + r2.width / 2;
          const my = Math.max(y1, y2) + 40;
          d = `M${x1},${y1} C${x1},${my} ${x2},${my} ${x2},${y2}`;
        }
        out.push({ key: `${l.id}`, d, color: TRAIT_COLOR[l.trait], dashed: l.trait === 'symbiosis' });
      }
      const key = out.map((a) => a.d).join('|');
      if (key !== lastKey) {
        lastKey = key;
        setArcs(out);
      }
      raf = requestAnimationFrame(tick);
    };
    tick();
    return () => cancelAnimationFrame(raf);
  }, [view]);
  return (
    <svg className="pair-links" aria-hidden>
      {arcs.map((a) => (
        <g key={a.key}>
          <path d={a.d} stroke="#000a" strokeWidth={9} fill="none" strokeLinecap="round" />
          <path d={a.d} stroke={a.color} strokeWidth={5} fill="none" strokeLinecap="round" strokeDasharray={a.dashed ? '9 6' : undefined} />
        </g>
      ))}
    </svg>
  );
}

export function AttackArrow({ view }: { view: PlayerView }) {
  const [attack, setAttack] = useState<{ a: { x: number; y: number }; b: { x: number; y: number } } | null>(null);
  useEffect(() => {
    if (!view.pending) {
      setAttack(null);
      return;
    }
    let raf = 0;
    let lastKey = '';
    const tick = () => {
      const p = view.pending;
      let atk: typeof attack = null;
      if (p) {
        const ra = rectOf(at.animalArt(p.attack.predator));
        const rb = rectOf(at.animalArt(p.attack.target));
        if (ra && rb) atk = { a: { x: ra.left + ra.width / 2, y: ra.top + ra.height / 2 }, b: { x: rb.left + rb.width / 2, y: rb.top + rb.height / 2 } };
      }
      const key = JSON.stringify(atk);
      if (key !== lastKey) {
        lastKey = key;
        setAttack(atk);
      }
      raf = requestAnimationFrame(tick);
    };
    tick();
    return () => cancelAnimationFrame(raf);
  }, [view]);
  if (!attack) return null;
  return (
    <div className="links-layer" aria-hidden>
      <ArrowPath a={attack.a} b={attack.b} color="#ff4a3a" still />
    </div>
  );
}
