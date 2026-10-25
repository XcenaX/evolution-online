// Pair traits drawn as arcs between the two animals, and the arrow of an attack waiting for a defence.
import { useEffect, useState } from 'react';
import type { PlayerView } from '@evo/engine';
import { TRAIT_COLOR } from '../art/traits';
import { ArrowPath } from '../director/FxLayer';
import { at, rectOf } from '../director/dom';

interface Arc {
  key: string;
  d: string;
  color: string;
  dashed: boolean;
  mx: number;
  my: number;
}

export function LinksLayer({ view }: { view: PlayerView }) {
  const [arcs, setArcs] = useState<Arc[]>([]);
  const [attack, setAttack] = useState<{ a: { x: number; y: number }; b: { x: number; y: number } } | null>(null);
  useEffect(() => {
    let raf = 0;
    let lastKey = '';
    const tick = () => {
      const out: Arc[] = [];
      for (const l of view.links) {
        const ra = rectOf(at.animalArt(l.a));
        const rb = rectOf(at.animalArt(l.b));
        if (!ra || !rb) continue;
        const ax = ra.left + ra.width / 2;
        const bx = rb.left + rb.width / 2;
        const ay = ra.top + 4;
        const by = rb.top + 4;
        const lift = 14 + Math.min(40, Math.abs(bx - ax) * 0.12) + (l.id % 3) * 6;
        const cy = Math.min(ay, by) - lift;
        out.push({
          key: `${l.id}`,
          d: `M${ax},${ay} C${ax},${cy} ${bx},${cy} ${bx},${by}`,
          color: TRAIT_COLOR[l.trait],
          dashed: l.trait === 'symbiosis',
          mx: (ax + bx) / 2,
          my: cy + (Math.min(ay, by) - cy) * 0.25,
        });
      }
      let atk: typeof attack = null;
      if (view.pending) {
        const ra = rectOf(at.animal(view.pending.attack.predator));
        const rb = rectOf(at.animal(view.pending.attack.target));
        if (ra && rb) atk = { a: { x: ra.left + ra.width / 2, y: ra.top + ra.height / 2 }, b: { x: rb.left + rb.width / 2, y: rb.top + rb.height / 2 } };
      }
      const key = out.map((a) => a.d).join('|') + JSON.stringify(atk);
      if (key !== lastKey) {
        lastKey = key;
        setArcs(out);
        setAttack(atk);
      }
      raf = requestAnimationFrame(tick);
    };
    tick();
    return () => cancelAnimationFrame(raf);
  }, [view]);
  return (
    <div className="links-layer" aria-hidden>
      <svg className="fx-svg">
        {arcs.map((a) => (
          <g key={a.key}>
            <path d={a.d} stroke="#0008" strokeWidth={6} fill="none" strokeLinecap="round" />
            <path d={a.d} stroke={a.color} strokeWidth={3} fill="none" strokeLinecap="round" strokeDasharray={a.dashed ? '7 5' : undefined} />
            <circle cx={a.mx} cy={a.my} r={4} fill={a.color} stroke="#0009" strokeWidth={1.5} />
          </g>
        ))}
      </svg>
      {attack && <ArrowPath a={attack.a} b={attack.b} color="#ff4a3a" still />}
    </div>
  );
}
