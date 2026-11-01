// The arrow of an attack waiting for a defence or a plant's counter-attack waiting for its target trait (over
// everything). Pair traits need no connectors any more: a pair card lies on the gap between two neighbours
// (AnimalCard / AnimalRow).
import { useEffect, useState } from 'react';
import { pendingAttack, type PlayerView } from '@evo/engine';
import { ArrowPath } from '../director/FxLayer';
import { at, rectOf } from '../director/dom';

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
      const d = view.pending;
      const p = pendingAttack(view) ?? (d?.kind === 'counter' ? { plant: d.plant, predator: -d.plant, target: d.target } : null);
      let atk: typeof attack = null;
      if (p) {
        // (a plant's attack: `predator` is no animal)
        const ra = rectOf(p.plant !== undefined ? at.plantArt(p.plant) : at.animalArt(p.predator));
        const rb = rectOf(at.animalArt(p.target));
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
