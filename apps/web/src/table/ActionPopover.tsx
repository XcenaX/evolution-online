// Feeding: the actions of the selected own animal, as buttons right on top of its card (phones: in the zoom).
import { useLayoutEffect, useState } from 'react';
import { motion } from 'motion/react';
import type { Cid, Intent } from '@evo/engine';
import { Token } from '../art/bits';
import { TraitIcon } from '../art/traits';
import { director } from '../director/director';
import { at, rectOf } from '../director/dom';
import { cancel, select } from './select';

/** The buttons of one animal's feeding actions; `big` — the phone zoom. `done` runs after a choice. */
export function ActionButtons({ id, actions, big = false, done }: { id: Cid; actions: Intent[]; big?: boolean; done?: () => void }) {
  const cls = big ? 'btn act' : 'btn small act';
  const act = (i: Intent) => {
    cancel();
    done?.();
    director.send(i);
  };
  const pick = (kind: 'attack' | 'piracy') => {
    done?.();
    select(kind === 'attack' ? { kind, predator: id } : { kind, pirate: id });
  };
  const take = actions.find((i) => i.t === 'takeFood');
  const attack = actions.some((i) => i.t === 'attack');
  const fats = actions.filter((i): i is Extract<Intent, { t: 'useFat' }> => i.t === 'useFat');
  const piracy = actions.some((i) => i.t === 'piracy');
  const graze = actions.find((i) => i.t === 'graze');
  const hib = actions.find((i) => i.t === 'hibernate');
  const warm = actions.find((i) => i.t === 'homeothermy');
  const ic = big ? 20 : 16;
  return (
    <>
      {actions.length === 0 && <span className="action-none">Этому животному сейчас нечего делать</span>}
      {take && (
        <button className={`${cls} food`} onClick={() => act(take)}>
          <Token color="red" size={ic + 2} /> Взять еду
        </button>
      )}
      {attack && (
        <button className={`${cls} hunt`} onClick={() => pick('attack')}>
          <TraitIcon trait="carnivorous" size={ic} color="currentColor" /> Атаковать…
        </button>
      )}
      {fats.map((i) => (
        <button key={i.count} className={`${cls} fat`} onClick={() => act(i)}>
          <Token color="yellow" size={ic} /> Жир ×{i.count}
        </button>
      ))}
      {piracy && (
        <button className={cls} onClick={() => pick('piracy')}>
          <TraitIcon trait="piracy" size={ic} color="currentColor" /> Пиратство…
        </button>
      )}
      {graze && (
        <button className={cls} onClick={() => act(graze)}>
          <TraitIcon trait="grazing" size={ic} color="currentColor" /> Топотун: уничтожить фишку
        </button>
      )}
      {warm && (
        <button className={`${cls} food`} onClick={() => act(warm)}>
          <TraitIcon trait="homeothermy" size={ic} color="currentColor" /> Ещё еда (Теплокровность)
        </button>
      )}
      {hib && (
        <button className={cls} onClick={() => act(hib)}>
          <TraitIcon trait="hibernation" size={ic} color="currentColor" /> Впасть в спячку
        </button>
      )}
    </>
  );
}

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
      <ActionButtons id={id} actions={actions} />
    </motion.div>
  );
}
