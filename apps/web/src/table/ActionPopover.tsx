// Feeding: the actions of the selected own animal, as buttons right on top of its card (phones: in the zoom).
import { useLayoutEffect, useRef, useState } from 'react';
import { motion } from 'motion/react';
import { TRAITS, has, type Cid, type Intent, type TraitId } from '@evo/engine';
import { LOC_TO } from './Banks';
import { Shelter, Token } from '../art/bits';
import { director, useDirector } from '../director/director';
import { TraitButton } from './Cards';
import { at, rectOf } from '../director/dom';
import { cancel, select, type PlantPickMode } from './select';

/** The buttons of one animal's feeding actions; `big` — the phone zoom. `done` runs after a choice. */
export function ActionButtons({ id, actions, big = false, done }: { id: Cid; actions: Intent[]; big?: boolean; done?: () => void }) {
  const cls = big ? 'btn act' : 'btn small act';
  const view = useDirector((s) => s.view);
  // Metamorphose: a second step — which trait card to drop
  const [meta, setMeta] = useState(false);
  // Continents: Migration — where to; Recombination — which pair, what to give, what to take
  const [migStep, setMigStep] = useState(false);
  const [rec, setRec] = useState<{ card: Cid; give?: Cid } | null>(null);
  const act = (i: Intent) => {
    cancel();
    done?.();
    director.send(i);
  };
  const pick = (kind: 'attack' | 'piracy') => {
    done?.();
    select(kind === 'attack' ? { kind, predator: id } : { kind, pirate: id });
  };
  // the plant is always clicked on the table, even when only one is possible (the owner's ruling: no auto-picks)
  const toPlant = (mode: PlantPickMode) => {
    done?.();
    select({ kind: 'plantPick', mode, animal: id });
  };
  const take = actions.find((i) => i.t === 'takeFood');
  const plantFood = actions.filter((i) => i.t === 'takePlantFood');
  const covers = actions.filter((i) => i.t === 'takeCover');
  const attack = actions.some((i) => i.t === 'attack');
  const fats = actions.filter((i): i is Extract<Intent, { t: 'useFat' }> => i.t === 'useFat');
  const piracy = actions.some((i) => i.t === 'piracy');
  const graze = actions.find((i) => i.t === 'graze');
  const hib = actions.find((i) => i.t === 'hibernate');
  const warms = actions.filter((i): i is Extract<Intent, { t: 'homeothermy' }> => i.t === 'homeothermy');
  const metas = actions.filter((i): i is Extract<Intent, { t: 'metamorphose' }> => i.t === 'metamorphose');
  const spec = actions.find((i) => i.t === 'specialize');
  const shell = actions.find((i) => i.t === 'takeShell');
  const a = view?.animals[id];
  const specTrait: TraitId = a?.traits.some((t) => t.trait === 'specB') ? 'specB' : 'specA';
  // a card of this animal: its own trait or a pair card lying beside it
  const traitOfCard = (cid: Cid): TraitId => a?.traits.find((t) => t.cid === cid)?.trait ?? view?.links.find((l) => l.cid === cid)?.trait ?? 'metamorphose';
  const ic = big ? 20 : 16;
  const migs = actions.filter((i): i is Extract<Intent, { t: 'migrate' }> => i.t === 'migrate');
  // Migration, or Flight used the same way (an animal with Flight and 1–2 traits)
  const migTrait: TraitId = a && !has(a, 'migration') && has(a, 'flight') ? 'flight' : 'migration';
  const migName = migTrait === 'flight' ? 'Полёт' : 'Миграция';
  const recs = actions.filter((i): i is Extract<Intent, { t: 'recombine' }> => i.t === 'recombine');
  const label = useDirector((s) => s.labels);
  const nameOf = (cid: Cid) => label[cid] ?? 'животное';
  if (migStep && migs.length)
    return (
      <>
        <span className="action-step">{migName}: куда?</span>
        {migs.map((i) => (
          <button key={i.to} className={`${cls} loc-btn loc-${i.to}`} onClick={() => act(i)}>
            {LOC_TO[i.to][0].toUpperCase() + LOC_TO[i.to].slice(1)}
          </button>
        ))}
        <button className={`${cls} secondary`} onClick={() => setMigStep(false)}>
          Назад
        </button>
      </>
    );
  if (rec && recs.length) {
    const l = view?.links.find((x) => x.cid === rec.card);
    const mineIsA = l?.a === id;
    const partner = l ? (mineIsA ? l.b : l.a) : id;
    const ofPair = recs.filter((i) => i.card === rec.card);
    const myCard = (i: Extract<Intent, { t: 'recombine' }>) => (mineIsA ? i.cardA : i.cardB);
    const theirCard = (i: Extract<Intent, { t: 'recombine' }>) => (mineIsA ? i.cardB : i.cardA);
    const traitOn = (animal: Cid, cid: Cid): TraitId => view?.animals[animal]?.traits.find((t) => t.cid === cid)?.trait ?? 'recombination';
    if (rec.give === undefined) {
      const gives = [...new Set(ofPair.map(myCard))];
      return (
        <>
          <span className="action-step">Рекомбинация: что отдаёт {nameOf(id)}?</span>
          {gives.map((c) => {
            const t = traitOn(id, c);
            return (
              <TraitButton key={c} trait={t} className={`${cls} meta-pick`} onClick={() => setRec({ card: rec.card, give: c })} data-tip={TRAITS[t].text}>
                {TRAITS[t].name}
              </TraitButton>
            );
          })}
          <button className={`${cls} secondary`} onClick={() => setRec(null)}>
            Назад
          </button>
        </>
      );
    }
    const takes = ofPair.filter((i) => myCard(i) === rec.give);
    return (
      <>
        <span className="action-step">…и что взять у {nameOf(partner)}?</span>
        {takes.map((i) => {
          const c = theirCard(i);
          const t = traitOn(partner, c);
          return (
            <TraitButton key={c} trait={t} className={`${cls} meta-pick`} onClick={() => act(i)} data-tip={TRAITS[t].text}>
              {TRAITS[t].name}
            </TraitButton>
          );
        })}
        <button className={`${cls} secondary`} onClick={() => setRec({ card: rec.card })}>
          Назад
        </button>
      </>
    );
  }
  if (meta && metas.length)
    return (
      <>
        <span className="action-step">Метаморфоза: что сбросить? (+1 синяя)</span>
        {metas.map((i) => {
          const t = traitOfCard(i.card);
          return (
            <TraitButton key={i.card} trait={t} className={`${cls} meta-pick`} onClick={() => act(i)} data-tip={TRAITS[t].text}>
              {TRAITS[t].name}
            </TraitButton>
          );
        })}
        <button className={`${cls} secondary`} onClick={() => setMeta(false)}>
          Назад
        </button>
      </>
    );
  return (
    <>
      {actions.length === 0 && <span className="action-none">Этому животному сейчас нечего делать</span>}
      {take && (
        <button className={`${cls} food`} onClick={() => act(take)}>
          <Token color="red" size={ic + 2} /> Взять еду
        </button>
      )}
      {plantFood.length > 0 && (
        <button className={`${cls} food`} onClick={() => toPlant('food')}>
          <Token color="red" size={ic + 2} /> Взять еду…
        </button>
      )}
      {covers.length > 0 && (
        <button className={`${cls} shelter`} onClick={() => toPlant('cover')} data-tip="Жетон убежища: животное с ним никто не атакует до вымирания">
          <Shelter size={ic + 4} /> Взять убежище…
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
          {graze.t === 'graze' && graze.plant !== undefined ? 'Топотун: фишка на растении' : 'Топотун: уничтожить фишку'}
        </TraitButton>
      )}
      {warms.length > 0 && (
        <TraitButton trait="homeothermy" className={cls} onClick={() => (warms[0].plant === undefined ? act(warms[0]) : toPlant('warm'))}>
          Ещё еда (Теплокровность)
        </TraitButton>
      )}
      {spec && (
        <TraitButton trait={specTrait} className={cls} onClick={() => act(spec)} data-tip="Красная фишка не из кормовой базы">
          Специализация: еда
        </TraitButton>
      )}
      {metas.length > 0 && (
        <TraitButton trait="metamorphose" className={cls} onClick={() => setMeta(true)} data-tip="Сбросить своё свойство и получить синюю фишку">
          Метаморфоза…
        </TraitButton>
      )}
      {shell && (
        <TraitButton trait="shell" className={cls} onClick={() => act(shell)} data-tip="Переложить раковину из центра стола на это животное">
          Занять раковину
        </TraitButton>
      )}
      {hib && (
        <TraitButton trait="hibernation" className={cls} onClick={() => act(hib)}>
          Впасть в спячку
        </TraitButton>
      )}
      {recs.length > 0 &&
        [...new Set(recs.map((i) => i.card))].map((card, k, all) => {
          const l = view?.links.find((x) => x.cid === card);
          const partner = l ? (l.a === id ? l.b : l.a) : undefined;
          return (
            <TraitButton key={`rec${card}`} trait="recombination" className={cls} onClick={() => setRec({ card })} data-tip={TRAITS.recombination.text}>
              {all.length > 1 && partner !== undefined ? `Рекомбинация с ${nameOf(partner).split(' · ').pop()}…` : 'Рекомбинация…'}
            </TraitButton>
          );
        })}
      {migs.length > 0 && (
        <TraitButton
          trait={migTrait}
          className={cls}
          onClick={() => (migs.length === 1 ? act(migs[0]) : setMigStep(true))}
          data-tip={migTrait === 'flight' ? 'Полёт с 1–2 свойствами: перелететь на другой континент. Это весь ход' : 'Перейти в другую локацию. Это весь ход: еды и других свойств уже не будет'}
        >
          {migs.length === 1 ? `${migName} ${LOC_TO[migs[0].to]}` : `${migName}…`}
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
  const box = useRef<HTMLDivElement>(null);
  // a long list of buttons (Metamorphose: which card) grows upwards rather than off the bottom of the window
  const [lift, setLift] = useState(0);
  useLayoutEffect(() => {
    const el = box.current;
    if (!el || !pos) return;
    const over = el.getBoundingClientRect().bottom + lift - (innerHeight - 6);
    const next = Math.max(0, Math.round(over));
    if (Math.abs(next - lift) > 1) setLift(next);
  });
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
  const w = Math.max(pos.w, 196);
  const left = Math.max(6, Math.min(innerWidth - w - 6, pos.l + pos.w / 2 - w / 2));
  return (
    <motion.div
      ref={box}
      className="action-pop on-card"
      style={{ left, top: pos.t + off - lift, width: w, minHeight: pos.h - off }}
      initial={{ opacity: 0, scale: 0.9 }}
      animate={{ opacity: 1, scale: 1 }}
      onClick={(e) => e.stopPropagation()}
    >
      <ActionButtons id={id} actions={actions} />
    </motion.div>
  );
}
