// «Растения»: a plant on the table, the row and the band of plants, the loupe with its printed card, the phone sheet
// and the actions that start from a plant. A plant reads like an animal: its trait cards tucked above it, the drawing
// and its name on a card, the red tokens in the dark window of the print, the green shelters in a corner.
import { useEffect, useLayoutEffect, useRef, useState, type ReactNode } from 'react';
import { create } from 'zustand';
import { motion } from 'motion/react';
import { LOC_NAMES, PLANTS, type Intent, type Loc, type Plant, type PlayerView } from '@evo/engine';
import { Shelter, Token } from '../art/bits';
import { TraitIcon } from '../art/traits';
import { director, useDirector } from '../director/director';
import { at, rectOf } from '../director/dom';
import type { TargetState } from './AnimalCard';
import { TraitButton, PlantSideLine } from './Cards';
import { place } from './AnimalLoupe';
import { APPLE, foodOn, growthLine, plantArt, plantOf, plantPrint, plantShort, plantSideArt, plantsOf, wantedAt } from './plants';
import { cancel, plantActions, select } from './select';

/** How a table shows a plant: what it means for the choice under way. */
export interface PlantUi {
  targetOf(p: Plant): TargetState;
  /** What the frame of a valid target says. */
  pickOf?(p: Plant): string | undefined;
  selected?: number | null;
  actionable?(p: Plant): boolean;
  onPlant?(p: Plant): void;
}

// ------------------------------------------------------------------------------------------ the loupe's target

interface LoupeTarget {
  id: number;
  el: HTMLElement;
}
const usePlantLoupe = create<{ target: LoupeTarget | null }>(() => ({ target: null }));
const plantLoupe = {
  enter: (id: number, el: HTMLElement) => usePlantLoupe.setState({ target: { id, el } }),
  leave: (el?: HTMLElement) => {
    const t = usePlantLoupe.getState().target;
    if (t && (!el || t.el === el)) usePlantLoupe.setState({ target: null });
  },
};

// ------------------------------------------------------------------------------------------ one plant

export function PlantCard(props: { plant: Plant; view: PlayerView; ui?: PlantUi; still?: boolean }) {
  const { plant: p, view, ui, still } = props;
  const name = useDirector((s) => s.plantNames[p.id]) ?? plantShort(p.kind);
  const names = useDirector((s) => s.plantNames);
  const mark = useDirector((s) => (still ? undefined : s.marks[`p${p.id}`]));
  const hidden = useDirector((s) => !still && !!s.hidden[`p${p.id}`]);
  const ref = useRef<HTMLDivElement>(null);
  const def = PLANTS[p.kind];
  const links = (view.plants?.links ?? []).filter((l) => l.a === p.id || l.b === p.id);
  const target = ui?.targetOf(p);
  const cls = [
    'plant',
    `k-${p.kind}`,
    p.struck ? 'struck' : '',
    target ? `t-${target}` : '',
    ui?.selected === p.id ? 'selected' : '',
    ui?.actionable?.(p) ? 'actionable' : '',
    mark ? `m-${mark.cls}` : '',
  ].join(' ');
  const strips = p.traits.length + links.length;
  // a crowded stack folds: the band keeps its height
  const room = strips > 3 ? 2 : 3;
  const shown = [...p.traits.map((t) => ({ key: `t${t.cid}`, side: t.trait, tail: undefined as ReactNode })), ...links.map((l) => ({ key: `m${l.cid}`, side: 'mycorrhiza' as const, tail: <i>⇄ {names[l.a === p.id ? l.b : l.a] ?? ''}</i> }))];
  return (
    <div
      ref={ref}
      className={cls}
      data-plant={still ? undefined : p.id}
      style={hidden ? { visibility: 'hidden' } : undefined}
      onClick={(e) => {
        if (!ui?.onPlant) return;
        e.stopPropagation();
        ui.onPlant(p);
      }}
      onPointerEnter={(e) => {
        if (!still && e.pointerType !== 'touch' && ref.current) plantLoupe.enter(p.id, ref.current);
      }}
      onPointerLeave={(e) => {
        if (e.pointerType !== 'touch') plantLoupe.leave(ref.current ?? undefined);
      }}
    >
      {target === 'valid' && !still && <span className="a-pick">{ui?.pickOf?.(p) ?? 'выбрать'}</span>}
      {strips > 0 && (
        <div className="p-traits">
          {shown.slice(0, room).map((s) => (
            <div key={s.key} className={`p-strip ${s.side === 'aquatic' ? 'aqua' : ''}`}>
              <img src={plantSideArt(s.side)} alt="" draggable={false} />
              <span>{s.tail ?? plantStripName(s.side)}</span>
            </div>
          ))}
          {strips > room && <div className="p-strip more">+{strips - room} ещё</div>}
        </div>
      )}
      <div className="p-card">
        <div className="p-pic">
          <img className="p-art" src={plantArt(p.kind)} alt="" draggable={false} />
          {def.fruit && <img className="p-apple" src={APPLE} alt="" title="С яблоком: хищнику можно" draggable={false} />}
          {p.covers > 0 && (
            <span className="p-covers" data-tip={`Убежищ: ${p.covers}`}>
              {Array.from({ length: Math.min(p.covers, 3) }, (_, i) => (
                <Shelter key={i} size={18} />
              ))}
              {p.covers > 3 && <b>×{p.covers}</b>}
            </span>
          )}
          {p.poisoned && (
            <span className="p-poison" data-tip="Съело ядовитое: погибнет в вымирание">
              <TraitIcon trait="poisonous" size={14} color="#c6ff6a" />
            </span>
          )}
          <span className="p-name">{name}</span>
        </div>
        <div className="p-food">
          <span className="p-tokens">
            {Array.from({ length: p.food }, (_, i) => (
              <Token key={i} color="red" size={14} />
            ))}
          </span>
          <b>
            {p.food}/{def.max}
          </b>
        </div>
      </div>
    </div>
  );
}

const STRIP: Record<string, string> = { officinalis: 'Лекарств.', rootVegetable: 'Корнеплод', proteinRich: 'Питательн.', mycorrhiza: 'Микориза', aquatic: 'Водное', tree: 'Дерево', spiky: 'Колючее', honey: 'Медонос', parasitic: 'Паразит' };
const plantStripName = (s: string) => STRIP[s] ?? s;

// ------------------------------------------------------------------------------------------ rows and bands

const PW_MIN = 92;
/** A covered plant still shows this much of itself: its name and its first tokens. */
const MIN_STEP = 30;

/** Plants on one line: as wide as the room allows, overlapping when there are too many (the later ones on top). */
export function PlantRow({ view, plants, ui, max = 124, scroll = false, empty }: { view: PlayerView; plants: Plant[]; ui: PlantUi; max?: number; scroll?: boolean; empty?: ReactNode }) {
  const ref = useRef<HTMLDivElement>(null);
  const n = plants.length;
  const [fit, setFit] = useState({ pw: max, gap: 8 });
  useLayoutEffect(() => {
    const el = ref.current;
    if (!el || scroll) return;
    const measure = () => {
      const w = el.clientWidth;
      const pw = Math.max(PW_MIN, Math.min(max, Math.floor((w - (n - 1) * 8) / Math.max(1, n))));
      const gap = n > 1 ? Math.max(MIN_STEP - pw, Math.min(8, Math.floor((w - n * pw) / (n - 1)))) : 8;
      setFit((f) => (f.pw === pw && f.gap === gap ? f : { pw, gap }));
    };
    const ro = new ResizeObserver(measure);
    ro.observe(el);
    measure();
    return () => ro.disconnect();
  }, [n, max, scroll]);
  return (
    <div ref={ref} className={`plant-row ${scroll ? 'scroll' : ''}`} style={{ ['--pw' as string]: `${scroll ? max : fit.pw}px`, ['--row-gap' as string]: `${scroll ? 6 : fit.gap}px` }}>
      {plants.map((p) => (
        <PlantCard key={p.id} plant={p} view={view} ui={ui} />
      ))}
      {n === 0 && empty}
    </div>
  );
}

/** Food on the plants of a location and what its animals still need. */
export function PlantTally({ view, loc }: { view: PlayerView; loc: Loc | null }) {
  const food = foodOn(view, loc);
  const wanted = wantedAt(view, loc);
  return (
    <span className="p-tally">
      <span data-tip="Еды на растениях">
        <Token color="red" size={13} /> <b>{food}</b>
      </span>
      <span className={view.phase === 'feeding' && wanted > food ? 'short' : ''} data-tip="Сколько еды нужно, чтобы наелись все животные (без запаса жира)">
        нужно <b>{wanted}</b>
      </span>
    </span>
  );
}

/**
 * The plants of the table without the large location board: a band across the top of the table (`strip`: a phone's
 * strip that scrolls sideways). With the Continents they are grouped by location.
 */
export function PlantBand({ view, ui, strip = false }: { view: PlayerView; ui: PlantUi; strip?: boolean }) {
  const cont = plantsOnContinents(view);
  const groups: { loc: Loc | null; plants: Plant[] }[] = cont ? (['laurasia', 'gondwana'] as Loc[]).map((loc) => ({ loc, plants: plantsOf(view, loc) })) : [{ loc: null, plants: plantsOf(view, null) }];
  const ref = useRef<HTMLDivElement>(null);
  const picking = (view.plants?.table ?? []).some((p) => ui.targetOf(p) === 'valid');
  // a phone: what is to be picked comes into sight
  useEffect(() => {
    if (!strip || !picking) return;
    ref.current?.scrollIntoView({ block: 'nearest', behavior: 'smooth' });
    ref.current?.querySelector('.plant.t-valid')?.scrollIntoView({ block: 'nearest', inline: 'center', behavior: 'smooth' });
  }, [strip, picking]);
  return (
    <div ref={ref} className={`plant-band ${strip ? 'strip' : ''} ${cont ? 'by-loc' : ''}`}>
      {groups.map(({ loc, plants }) => (
        <section key={loc ?? 'all'} className={`plant-group ${loc ? `loc-${loc}` : ''}`} style={{ flexGrow: Math.max(2, plants.length) }}>
          <div className="pg-head">
            <b>{loc ? LOC_NAMES[loc] : 'Растения'}</b>
            <PlantTally view={view} loc={loc} />
          </div>
          <PlantRow view={view} plants={plants} ui={ui} max={strip ? 104 : 124} scroll={strip} empty={<span className="pg-empty">нет растений</span>} />
        </section>
      ))}
    </div>
  );
}

const plantsOnContinents = (v: PlayerView) => (v.sets ?? []).includes('continents');

// ------------------------------------------------------------------------------------------ the printed card

/** The printed card with its tokens in the dark window. The Liana and the Parasite have no print: drawn the same way. */
export function PrintedPlant({ plant: p, name, w }: { plant: Plant; name: string; w: number }) {
  const def = PLANTS[p.kind];
  const print = plantPrint(p.kind);
  return (
    <div className={`pcard k-${p.kind} ${print ? '' : 'drawn'}`} style={{ width: w, height: Math.round(w * 0.4545), ['--pcw' as string]: `${w}px` }}>
      {print ? (
        <img className="pcard-img" src={print} alt={def.name} draggable={false} />
      ) : (
        <>
          <span className="pcard-drawn-window" />
          <div className="pcard-side">
            <b>{def.en.toUpperCase()}</b>
            <span>{def.name}</span>
            <p>{def.text}</p>
          </div>
          <img className="pcard-art" src={plantArt(p.kind)} alt="" draggable={false} />
        </>
      )}
      {!print && def.fruit && <img className="pcard-apple" src={APPLE} alt="" draggable={false} />}
      <div className="pcard-tokens" aria-label={`${name}: ${p.food} еды, ${p.covers} убежищ`}>
        {Array.from({ length: p.food }, (_, i) => (
          <Token key={`r${i}`} color="red" size={Math.round(w * 0.06)} />
        ))}
        {Array.from({ length: p.covers }, (_, i) => (
          <Shelter key={`g${i}`} size={Math.round(w * 0.07)} />
        ))}
      </div>
    </div>
  );
}

/** Everything about a plant in words: the loupe and the phone sheet. */
function PlantFacts({ plant: p, view }: { plant: Plant; view: PlayerView }) {
  const names = useDirector((s) => s.plantNames);
  const def = PLANTS[p.kind];
  const links = (view.plants?.links ?? []).filter((l) => l.a === p.id || l.b === p.id);
  const host = p.host !== undefined ? plantOf(view, p.host) : undefined;
  return (
    <>
      <div className="aloupe-food">
        Еда {p.food} из {def.max}
        {p.covers > 0 && ` · убежищ ${p.covers}`}
      </div>
      <div className="aloupe-states">
        <span>{def.fruit ? 'С яблоком: хищнику можно' : 'Без яблока: хищнику нельзя'}</span>
        {p.loc && <span>{LOC_NAMES[p.loc]}</span>}
        {host && <span>Растёт на: {names[host.id] ?? plantShort(host.kind)}</span>}
        {p.struck && <span>Уже нападало в эту фазу питания</span>}
        {p.poisoned && <span>Съело ядовитое: погибнет в вымирание</span>}
        {p.rescued && <span>Спасено без еды: получит фишку в конце роста</span>}
      </div>
      <div className="aloupe-attack ploupe-grow">Рост: {growthLine(p.kind)}</div>
      {(p.traits.length > 0 || links.length > 0) && (
        <div className="aloupe-traits">
          {p.traits.map((t) => (
            <PlantSideLine key={t.cid} side={t.trait} />
          ))}
          {links.map((l) => (
            <PlantSideLine key={l.cid} side="mycorrhiza" note={`⇄ ${names[l.a === p.id ? l.b : l.a] ?? ''}`} />
          ))}
        </div>
      )}
    </>
  );
}

/** Loupe of a plant, as of an animal: the printed card with its growth table and the facts in words. */
export function PlantLoupe({ view }: { view: PlayerView }) {
  const target = usePlantLoupe((s) => s.target);
  const names = useDirector((s) => s.plantNames);
  const [shown, setShown] = useState<{ id: number; rect: DOMRect } | null>(null);
  const [pos, setPos] = useState<{ left: number; top: number } | null>(null);
  const box = useRef<HTMLDivElement>(null);
  useEffect(() => {
    if (!target) return setShown(null);
    const t = setTimeout(() => setShown({ id: target.id, rect: target.el.getBoundingClientRect() }), 260);
    return () => clearTimeout(t);
  }, [target]);
  // the plant may leave the table while hovered: no pointerleave then; a press or a key closes it like the animal's
  useEffect(() => {
    if (!target) return;
    let raf = 0;
    const tick = () => {
      if (!target.el.isConnected) return plantLoupe.leave();
      raf = requestAnimationFrame(tick);
    };
    raf = requestAnimationFrame(tick);
    const off = () => plantLoupe.leave();
    window.addEventListener('pointerdown', off, true);
    window.addEventListener('keydown', off, true);
    return () => {
      cancelAnimationFrame(raf);
      window.removeEventListener('pointerdown', off, true);
      window.removeEventListener('keydown', off, true);
    };
  }, [target]);
  useLayoutEffect(() => {
    const el = box.current;
    if (!el || !shown) return setPos(null);
    const r = el.getBoundingClientRect();
    setPos(place(shown.rect, window.innerWidth, window.innerHeight, r.width, r.height));
  }, [shown]);
  const p = shown ? plantOf(view, shown.id) : undefined;
  if (!shown || !p) return null;
  const name = names[p.id] ?? plantShort(p.kind);
  const w = Math.min(420, Math.round(window.innerWidth * 0.3));
  return (
    <div ref={box} className="aloupe ploupe" style={{ left: pos?.left ?? -9999, top: pos?.top ?? -9999, width: Math.max(w, 330) }} aria-hidden>
      <PrintedPlant plant={p} name={name} w={Math.max(w, 330)} />
      <div className="aloupe-panel panel-parchment">
        <div className="aloupe-head">
          <b>{name}</b>
        </div>
        <PlantFacts plant={p} view={view} />
      </div>
    </div>
  );
}

// ------------------------------------------------------------------------------------------ actions from a plant

/** The buttons of a plant's actions; `big` — the phone sheet. `done` runs after a choice. */
export function PlantActionButtons({ id, actions, big = false, done }: { id: number; actions: Intent[]; big?: boolean; done?: () => void }) {
  const cls = big ? 'btn act' : 'btn small act';
  const attack = actions.some((i) => i.t === 'plantAttack');
  const feed = actions.find((i) => i.t === 'parasiteFeed');
  return (
    <>
      {attack && (
        <TraitButton
          trait="carnivorous"
          className={cls}
          onClick={() => {
            done?.();
            select({ kind: 'plantAttack', plant: id });
          }}
        >
          Натравить…
        </TraitButton>
      )}
      {feed && (
        <button
          className={`${cls} food`}
          onClick={() => {
            cancel();
            done?.();
            director.send(feed);
          }}
          data-tip="Вместо других действий: красная фишка с хозяина на Паразита"
        >
          <Token color="red" size={big ? 22 : 18} /> Фишку с хозяина
        </button>
      )}
    </>
  );
}

/** The actions of the selected plant, over it. */
export function PlantPopover({ id, legal }: { id: number; legal: Intent[] }) {
  const [pos, setPos] = useState<{ l: number; t: number; h: number } | null>(null);
  useLayoutEffect(() => {
    let raf = 0;
    const tick = () => {
      const r = rectOf(at.plantArt(id));
      if (r) setPos((p) => (p && Math.abs(p.l - r.left) < 0.5 && Math.abs(p.t - r.bottom) < 0.5 ? p : { l: r.left + r.width / 2, t: r.bottom, h: r.height }));
      raf = requestAnimationFrame(tick);
    };
    tick();
    return () => cancelAnimationFrame(raf);
  }, [id]);
  if (!pos) return null;
  const w = 196;
  return (
    <motion.div
      className="action-pop on-card"
      style={{ left: Math.max(6, Math.min(innerWidth - w - 6, pos.l - w / 2)), top: pos.t + 4, width: w }}
      initial={{ opacity: 0, scale: 0.9 }}
      animate={{ opacity: 1, scale: 1 }}
      onClick={(e) => e.stopPropagation()}
    >
      <PlantActionButtons id={id} actions={plantActions(id, legal)} />
    </motion.div>
  );
}

/** Phones: a tap on a plant: its printed card, every fact, and what may be done with it. */
export function PlantSheetBody({ plant, view, legal, onClose }: { plant: Plant; view: PlayerView; legal: Intent[]; onClose(): void }) {
  const names = useDirector((s) => s.plantNames);
  const actions = plantActions(plant.id, legal);
  const w = Math.min(window.innerWidth - 44, 420);
  return (
    <div className="sheet-body plant-sheet">
      <PrintedPlant plant={plant} name={names[plant.id] ?? plantShort(plant.kind)} w={w} />
      <div className="azoom-text panel-parchment">
        <PlantFacts plant={plant} view={view} />
      </div>
      {actions.length > 0 && (
        <div className="zoom-actions">
          <PlantActionButtons id={plant.id} actions={actions} big done={onClose} />
        </div>
      )}
    </div>
  );
}
