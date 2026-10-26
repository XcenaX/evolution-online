// Feeding: the actions of the selected own animal, as buttons right on top of its card (phones: in the zoom).
import { useLayoutEffect, useState } from 'react';
import { motion } from 'motion/react';
import type { Cid, Intent } from '@evo/engine';
import { Token } from '../art/bits';
import { director } from '../director/director';
import { TraitButton } from './Cards';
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
      {/* actions of a trait wear its picture and card colour */}
      {attack && (
        <TraitButton trait="carnivorous" className={cls} onClick={() => pick('attack')}>
          Атаковать…
        </TraitButton>
      )}
      {fats.map((i) => (
        <TraitButton key={i.count} trait="fatTissue" className={cls} onClick={() => act(i)}>
          <Token color="yellow" size={ic} /> Жир ×{i.count}
        </TraitButton>
      ))}
      {piracy && (
        <TraitButton trait="piracy" className={cls} onClick={() => pick('piracy')}>
          Пиратство…
        </TraitButton>
      )}
      {graze && (
        <TraitButton trait="grazing" className={cls} onClick={() => act(graze)}>
          Топотун: уничтожить фишку
        </TraitButton>
      )}
      {warm && (
        <TraitButton trait="homeothermy" className={cls} onClick={() => act(warm)}>
          Ещё еда (Теплокровность)
        </TraitButton>
      )}
      {hib && (
        <TraitButton trait="hibernation" className={cls} onClick={() => act(hib)}>
          Впасть в спячку
        </TraitButton>
      )}
    </>
  );
}

/**
 * The actions over the selected animal, lying right on its picture: nothing else on the table gets covered (the
 * centre, the queue, the food bank). A narrow card gets a strip a little wider than itself, centred on it.
 */
export function ActionPopover({ id, actions }: { id: Cid; actions: Intent[] }) {
  const [pos, setPos] = useState<{ l: number; t: number; w: number; h: number } | null>(null);
  useLayoutEffect(() => {
    let raf = 0;
    const tick = () => {
      const pic = rectOf(`${at.animal(id)} .a-pic`);
      if (pic) {
        const next = { l: pic.left, t: pic.top, w: pic.width, h: pic.height };
        setPos((p) => (p && (Object.keys(next) as (keyof typeof next)[]).every((k) => Math.abs(p[k] - next[k]) < 0.5) ? p : next));
      }
      raf = requestAnimationFrame(tick);
    };
    tick();
    return () => cancelAnimationFrame(raf);
  }, [id]);
  if (!pos) return null;
  // a tall picture keeps its number badge in sight
  const off = pos.h >= 100 ? 28 : 0;
  const w = Math.max(pos.w, 170);
  const left = Math.max(6, Math.min(innerWidth - w - 6, pos.l + pos.w / 2 - w / 2));
  return (
    <motion.div
      className="action-pop on-card"
      style={{ left, top: pos.t + off, width: w, minHeight: pos.h - off }}
      initial={{ opacity: 0, scale: 0.9 }}
      animate={{ opacity: 1, scale: 1 }}
      onClick={(e) => e.stopPropagation()}
    >
      <ActionButtons id={id} actions={actions} />
    </motion.div>
  );
}
