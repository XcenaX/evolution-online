// «ТВОЙ ВЫБОР» (ЭСБМ DecisionPanel): the defence choice and the target prompts, plus the main action button of the
// centre (Пас / Завершить ход). What to do in general is said by the status line of the top bar.
import type { ReactNode } from 'react';
import { AnimatePresence, motion } from 'motion/react';
import { CARD_DEFS, TRAITS, pendingAttack, type Cid, type Intent, type PlayerView } from '@evo/engine';
import { useDirector } from '../director/director';
import { Shelter, Token } from '../art/bits';
import { TraitPic } from '../art/print';
import { ClockBar, type MoveClock } from './Clock';
import { Ambush, CounterPick, Defence, Follow, GrowFirst, HoneyPick, IntellectStep, PlantIgnoreStep, Regenerate, act } from './Decisions';
import { isPlants, plantSideArt, plantSideName, plantSideText } from './plants';
import { cancel, type Selection } from './select';

/** The big button in the centre of the table. */
export function MainAction(p: { view: PlayerView; legal: Intent[]; sel: Selection; idle: boolean; onShowResult(): void }) {
  const { view, legal, sel } = p;
  if (!p.idle) return null;
  if (view.phase === 'gameOver')
    return (
      <button className="btn gold big" onClick={p.onShowResult}>
        Итоги
      </button>
    );
  if (!legal.length || legal.some((i) => i.t === 'defend' || i.t === 'ambush' || i.t === 'follow' || i.t === 'regenerate' || i.t === 'counterIgnore' || i.t === 'honeyFrom' || i.t === 'growFirst')) return null;
  if (
    sel.kind === 'trait' ||
    sel.kind === 'attack' ||
    sel.kind === 'piracy' ||
    sel.kind === 'animal' ||
    sel.kind === 'shell' ||
    sel.kind === 'intellect' ||
    sel.kind === 'plantPick' ||
    sel.kind === 'plantIgnore' ||
    sel.kind === 'plant' ||
    sel.kind === 'plantAttack' ||
    sel.kind === 'plantTrait' ||
    sel.kind === 'specPlant'
  )
    return (
      <button className="btn secondary big" onClick={cancel}>
        Отмена
      </button>
    );
  const pass = legal.find((i) => i.t === 'pass');
  if (pass)
    return (
      <button className="btn secondary big main-act" onClick={() => act(pass)} data-tip="Больше не выкладывать карты в этом ходу">
        Пас
      </button>
    );
  const end = legal.find((i) => i.t === 'endTurn');
  if (end)
    return (
      <button className="btn big main-act" onClick={() => act(end)}>
        Завершить ход
      </button>
    );
  // food must be taken first: the status line says how, a dead button would only distract
  return null;
}

/** The panel over the centre: defence, or which animal to pick for the chosen card / predator. */
export function DecisionPanel(p: { view: PlayerView; legal: Intent[]; sel: Selection; me: string; idle: boolean; clock?: MoveClock | null }) {
  const labels = useDirector((s) => s.labels);
  const plantNames = useDirector((s) => s.plantNames);
  const pl = (id: number) => plantNames[id] ?? 'растение';
  // (a plant's attack: `predator` is minus the plant's id)
  const label = (cid: Cid) => (cid < 0 ? pl(-cid) : (labels[cid] ?? 'животное'));
  const { view, legal, sel, idle } = p;
  const clockEl = idle && p.clock && view.phase !== 'gameOver' && p.clock.pid === p.me ? <ClockBar clock={p.clock} mine /> : null;
  let body: ReactNode = null;
  let key = 'none';
  if (idle && legal.some((i) => i.t === 'defend')) {
    const atk = pendingAttack(view);
    key = `defence-${atk?.predator}-${atk?.target}`;
    body = <Defence key={key} view={view} legal={legal} me={p.me} label={label} clock={clockEl} />;
  } else if (idle && legal.some((i) => i.t === 'ambush')) {
    key = `ambush-${view.pending?.kind === 'ambush' ? view.pending.target : ''}`;
    body = <Ambush key={key} view={view} legal={legal} me={p.me} label={label} clock={clockEl} />;
  } else if (idle && legal.some((i) => i.t === 'follow')) {
    key = `follow-${view.pending?.kind === 'follow' ? view.pending.migrant : ''}`;
    body = <Follow key={key} view={view} legal={legal} me={p.me} label={label} clock={clockEl} />;
  } else if (idle && legal.some((i) => i.t === 'regenerate')) {
    key = `regen-${view.pending?.kind === 'regenerate' ? view.pending.remnant : ''}`;
    body = <Regenerate key={key} view={view} legal={legal} me={p.me} label={label} clock={clockEl} />;
  } else if (idle && legal.some((i) => i.t === 'counterIgnore')) {
    key = `counter-${view.pending?.kind === 'counter' ? view.pending.target : ''}`;
    body = <CounterPick key={key} view={view} legal={legal} me={p.me} label={label} clock={clockEl} />;
  } else if (idle && legal.some((i) => i.t === 'honeyFrom')) {
    key = 'honey';
    body = <HoneyPick key={key} view={view} legal={legal} me={p.me} label={label} clock={clockEl} />;
  } else if (idle && legal.some((i) => i.t === 'growFirst')) {
    key = 'grow';
    body = <GrowFirst key={key} view={view} legal={legal} me={p.me} label={label} clock={clockEl} />;
  } else if (idle && legal.length && sel.kind === 'plantIgnore') {
    key = `ignore-${sel.animal}-${sel.plant}`;
    body = <PlantIgnoreStep view={view} legal={legal} me={p.me} label={label} clock={clockEl} animal={sel.animal} plant={sel.plant} />;
  } else if (idle && legal.length && sel.kind === 'intellect') {
    key = `intellect-${sel.predator}-${sel.target}`;
    body = <IntellectStep view={view} legal={legal} me={p.me} label={label} clock={clockEl} predator={sel.predator} target={sel.target} />;
  } else if (idle && legal.length && sel.kind === 'shell') {
    key = 'shell';
    body = <Slim icon={<TraitPic trait="shell" className="dp-pic" />} kicker="Твой ход · питание" title="Раковина" prompt="На какое своё животное её переложить? Ткни в животное" note={TRAITS.shell.text} clock={clockEl} />;
  } else if (idle && legal.length && sel.kind === 'trait') {
    const t = CARD_DEFS[view.cards[sel.cid]].traits[sel.side]!;
    const d = TRAITS[t];
    key = `trait-${sel.cid}-${sel.side}-${sel.first ?? ''}`;
    const what = d.pair
      ? sel.first === undefined
        ? t === 'symbiosis'
          ? 'Выбери симбионта — того, кто защищает'
          : 'Выбери первое животное пары'
        : `Теперь второе животное (первое — ${label(sel.first)})`
      : d.hostile
        ? 'Выбери чужое животное'
        : t === 'rStrategy'
          ? 'Выбери любое животное'
          : 'Выбери своё животное';
    // (with the Plants a Specialization is a bond to one plant, not what its card says)
    const note = isPlants(view) && (t === 'specA' || t === 'specB') ? 'С Растениями: животное ест только с выбранного растения, его свойства не мешают.' : d.text;
    body = (
      <Slim icon={<TraitPic trait={t} className="dp-pic" />} kicker="Твой ход · свойство" title={`«${d.name}»`} prompt={what} note={note} clock={clockEl} />
    );
  } else if (idle && legal.length && sel.kind === 'plantTrait') {
    const side = CARD_DEFS[view.cards[sel.cid]].plant!;
    key = `plant-${sel.cid}-${sel.first ?? ''}`;
    const what = side === 'mycorrhiza' ? (sel.first === undefined ? 'Выбери первое растение' : `Теперь второе (первое — ${pl(sel.first)})`) : 'Выбери растение';
    body = <Slim icon={<img className="trait-pic dp-pic" src={plantSideArt(side)} alt="" draggable={false} />} kicker="Твой ход · на растение" title={`«${plantSideName(side)}»`} prompt={what} note={plantSideText(side)} clock={clockEl} />;
  } else if (idle && legal.length && sel.kind === 'specPlant') {
    key = 'spec-plant';
    body = <Slim icon={<TraitPic trait="specA" className="dp-pic" />} kicker="Твой ход · свойство" title="Специализация" prompt={`С какого растения ест ${label(sel.target)}? Только с него, зато любые свойства растения не мешают`} clock={clockEl} />;
  } else if (idle && legal.length && sel.kind === 'plantPick') {
    key = `pick-${sel.mode}-${sel.animal}`;
    body = (
      <Slim
        icon={sel.mode === 'cover' ? <Shelter size={34} /> : <Token color="red" size={30} />}
        kicker="Твой ход · питание"
        title={sel.mode === 'cover' ? 'Убежище' : sel.mode === 'warm' ? 'Теплокровность' : 'Еда'}
        prompt={sel.mode === 'cover' ? `С какого растения ${label(sel.animal)} возьмёт жетон?` : `С какого растения ест ${label(sel.animal)}? Подходящие подсвечены`}
        clock={clockEl}
      />
    );
  } else if (idle && legal.length && sel.kind === 'plantAttack') {
    key = 'plant-attack';
    body = <Slim icon={<TraitPic trait="carnivorous" className="dp-pic" />} kicker="Твой ход · питание" title="Нападение" prompt={`Кого атакует ${pl(sel.plant)}? Можно и своего. Цели — в рамке «под прицелом»`} clock={clockEl} />;
  } else if (idle && legal.length && (sel.kind === 'attack' || sel.kind === 'piracy')) {
    key = sel.kind;
    const who = sel.kind === 'attack' ? sel.predator : sel.pirate;
    body = (
      <Slim
        icon={<TraitPic trait={sel.kind === 'attack' ? 'carnivorous' : 'piracy'} className="dp-pic" />}
        kicker="Твой ход · питание"
        title={sel.kind === 'attack' ? 'Охота!' : 'Пиратство'}
        prompt={sel.kind === 'attack' ? `Кого атакует ${label(who)}? Цели — в рамке «под прицелом»` : `У кого крадёт ${label(who)}? Цели — в рамке «под прицелом»`}
        clock={clockEl}
      />
    );
  }
  return (
    <div className="dp-wrap">
      <AnimatePresence mode="wait">
        {body && (
          <motion.div
            key={key}
            className={`dp decision-panel ${/^(defence|ambush|intellect|follow|regen|counter|honey|grow|ignore)/.test(key) ? '' : 'slim'}`}
            initial={{ opacity: 0, y: 24, scale: 0.97 }}
            animate={{ opacity: 1, y: 0, scale: 1 }}
            exit={{ opacity: 0, y: 14, scale: 0.97 }}
            transition={{ type: 'spring', stiffness: 380, damping: 32 }}
            role="dialog"
            aria-label="Решение"
          >
            {body}
          </motion.div>
        )}
      </AnimatePresence>
    </div>
  );
}

/**
 * A target prompt: one low strip that stays within the centre row, so the animals to pick — mine below, the
 * opponents' above — are never covered by it.
 */
function Slim(p: { icon: ReactNode; kicker: string; title: string; prompt: string; note?: string; clock: ReactNode }) {
  return (
    <div className="dp-head dp-slim" aria-label={p.kicker}>
      <span className="dp-icon">{p.icon}</span>
      <div className="dp-text">
        <div className="dp-line">
          <h2 className="dp-action">{p.title}</h2>
          <span className="dp-prompt">{p.prompt}</span>
        </div>
        {p.note && (
          <div className="dp-note" title={p.note}>
            {p.note}
          </div>
        )}
      </div>
      {p.clock && <div className="dp-slim-clock">{p.clock}</div>}
      <button className="btn secondary small dp-cancel" onClick={cancel}>
        Отмена
      </button>
    </div>
  );
}

