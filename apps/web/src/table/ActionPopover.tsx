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

/**
 * The actions over the selected animal. On a card wide enough they lie right on its picture (nothing else on the
 * table gets covered: the centre, the queue and the neighbours stay readable); a narrow card gets them above it.
 */
export function ActionPopover({ id, actions }: { id: Cid; actions: Intent[] }) {
  const [pos, setPos] = useState<{ l: number; t: number; w: number; h: number; top: number; bottom: number } | null>(null);
  useLayoutEffect(() => {
    let raf = 0;
    const tick = () => {
      const card = rectOf(at.animal(id));
      const pic = rectOf(`${at.animal(id)} .a-pic`);
      if (card && pic) {
        const next = { l: pic.left, t: pic.top, w: pic.width, h: pic.height, top: card.top, bottom: card.bottom };
        setPos((p) => (p && (Object.keys(next) as (keyof typeof next)[]).every((k) => Math.abs(p[k] - next[k]) < 0.5) ? p : next));
      }
      raf = requestAnimationFrame(tick);
    };
    tick();
    return () => cancelAnimationFrame(raf);
  }, [id]);
  if (!pos) return null;
  if (pos.w >= 140) {
    // a tall picture keeps its number badge in sight
    const off = pos.h >= 100 ? 28 : 0;
    return (
      <motion.div
        className="action-pop on-card"
        style={{ left: pos.l, top: pos.t + off, width: pos.w, minHeight: pos.h - off }}
        initial={{ opacity: 0, scale: 0.9 }}
        animate={{ opacity: 1, scale: 1 }}
        onClick={(e) => e.stopPropagation()}
      >
        <ActionButtons id={id} actions={actions} />
      </motion.div>
    );
  }
  const above = pos.top > 150;
  const x = Math.max(110, Math.min(innerWidth - 110, pos.l + pos.w / 2));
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
