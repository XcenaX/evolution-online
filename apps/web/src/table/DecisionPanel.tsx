// «ТВОЙ ВЫБОР» (ЭСБМ DecisionPanel): the defence choice and the target prompts, plus the main action button of the
// centre (Пас / Завершить ход). What to do in general is said by the status line of the top bar.
import type { ReactNode } from 'react';
import { AnimatePresence, motion } from 'motion/react';
import { CARD_DEFS, TRAITS, pendingAttack, type Cid, type Intent, type PlayerView } from '@evo/engine';
import { useDirector } from '../director/director';
import { TraitPic } from '../art/print';
import { ClockBar, type MoveClock } from './Clock';
import { Ambush, Defence, Follow, IntellectStep, Regenerate, act } from './Decisions';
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
  if (!legal.length || legal.some((i) => i.t === 'defend' || i.t === 'ambush' || i.t === 'follow' || i.t === 'regenerate')) return null;
  if (sel.kind === 'trait' || sel.kind === 'attack' || sel.kind === 'piracy' || sel.kind === 'animal' || sel.kind === 'shell' || sel.kind === 'intellect')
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
  const label = (cid: Cid) => labels[cid] ?? 'животное';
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
    body = (
      <Slim icon={<TraitPic trait={t} className="dp-pic" />} kicker="Твой ход · свойство" title={`«${d.name}»`} prompt={what} note={d.text} clock={clockEl} />
    );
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
            className={`dp decision-panel ${/^(defence|ambush|intellect|follow|regen)/.test(key) ? '' : 'slim'}`}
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

