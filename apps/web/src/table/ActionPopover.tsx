// Feeding: the actions of the selected own animal, as buttons right on top of its card.
import { useLayoutEffect, useState } from 'react';
import { motion } from 'motion/react';
import type { Cid, Intent } from '@evo/engine';
import { Token } from '../art/bits';
import { TraitIcon } from '../art/traits';
import { director } from '../director/director';
import { at, rectOf } from '../director/dom';
import { cancel, select } from './select';

export function ActionPopover({ id, actions }: { id: Cid; actions: Intent[] }) {
  const [pos, setPos] = useState<{ x: number; top: number; bottom: number } | null>(null);
  useLayoutEffect(() => {
    let raf = 0;
    const tick = () => {
      const r = rectOf(at.animal(id));
      if (r) setPos((p) => (p && p.x === r.left + r.width / 2 && p.top === r.top && p.bottom === r.bottom ? p : { x: r.left + r.width / 2, top: r.top, bottom: r.bottom }));
      raf = requestAnimationFrame(tick);
    };
    tick();
    return () => cancelAnimationFrame(raf);
  }, [id]);
  if (!pos) return null;
  const act = (i: Intent) => {
    cancel();
    director.send(i);
  };
  const take = actions.find((i) => i.t === 'takeFood');
  const attack = actions.some((i) => i.t === 'attack');
  const fats = actions.filter((i): i is Extract<Intent, { t: 'useFat' }> => i.t === 'useFat');
  const piracy = actions.some((i) => i.t === 'piracy');
  const graze = actions.find((i) => i.t === 'graze');
  const hib = actions.find((i) => i.t === 'hibernate');
  const warm = actions.find((i) => i.t === 'homeothermy');
  const above = pos.top > 150;
  const x = Math.max(110, Math.min(innerWidth - 110, pos.x));
  return (
    <motion.div
      className={`action-pop panel-wood ${above ? 'above' : 'below'}`}
      style={{ left: x, top: above ? pos.top - 8 : pos.bottom + 8, x: '-50%', y: above ? '-100%' : 0 }}
      initial={{ opacity: 0, scale: 0.85 }}
      animate={{ opacity: 1, scale: 1 }}
      onClick={(e) => e.stopPropagation()}
    >
      {actions.length === 0 && <span className="action-none">Этому животному сейчас нечего делать</span>}
      {take && (
        <button className="btn small act food" onClick={() => act(take)}>
          <Token color="red" size={18} /> Взять еду
        </button>
      )}
      {attack && (
        <button className="btn small act hunt" onClick={() => select({ kind: 'attack', predator: id })}>
          <TraitIcon trait="carnivorous" size={16} color="currentColor" /> Атаковать…
        </button>
      )}
      {fats.map((i) => (
        <button key={i.count} className="btn small act fat" onClick={() => act(i)}>
          <Token color="yellow" size={16} /> Жир ×{i.count}
        </button>
      ))}
      {piracy && (
        <button className="btn small act" onClick={() => select({ kind: 'piracy', pirate: id })}>
          <TraitIcon trait="piracy" size={16} color="currentColor" /> Пиратство…
        </button>
      )}
      {graze && (
        <button className="btn small act" onClick={() => act(graze)}>
          <TraitIcon trait="grazing" size={16} color="currentColor" /> Топотун: уничтожить фишку
        </button>
      )}
      {warm && (
        <button className="btn small act food" onClick={() => act(warm)}>
          <TraitIcon trait="homeothermy" size={16} color="currentColor" /> Ещё еда (Теплокровность)
        </button>
      )}
      {hib && (
        <button className="btn small act" onClick={() => act(hib)}>
          <TraitIcon trait="hibernation" size={16} color="currentColor" /> Впасть в спячку
        </button>
      )}
    </motion.div>
  );
}
