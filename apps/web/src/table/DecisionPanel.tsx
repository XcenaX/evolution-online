// «ТВОЙ ВЫБОР» (ЭСБМ DecisionPanel): the defence choice and the target prompts, plus the main action button of the
// centre (Пас / Завершить ход). What to do in general is said by the status line of the top bar.
import type { ReactNode } from 'react';
import { AnimatePresence, motion } from 'motion/react';
import { CARD_DEFS, TRAITS, pendingAttack, type Cid, type Intent, type PlayerView } from '@evo/engine';
import { TraitIcon } from '../art/traits';
import { director, useDirector } from '../director/director';
import { AnimalCard } from './AnimalCard';
import { TraitButton } from './Cards';
import { TraitPic } from '../art/print';
import { ClockBar, type MoveClock } from './Clock';
import { Avatar } from './players';
import { cancel, type Selection } from './select';

const act = (i: Intent) => {
  cancel();
  director.send(i);
};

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
  if (!legal.length || legal.some((i) => i.t === 'defend')) return null;
  if (sel.kind === 'trait' || sel.kind === 'attack' || sel.kind === 'piracy' || sel.kind === 'animal')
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
    key = 'defence';
    body = <Defence view={view} legal={legal} me={p.me} label={label} clock={clockEl} />;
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
            className={`dp decision-panel ${key === 'defence' ? '' : 'slim'}`}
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

function Defence(props: { view: PlayerView; legal: Intent[]; me: string; label: (c: Cid) => string; clock: ReactNode }) {
  const { view, legal, label } = props;
  const atk = pendingAttack(view)!;
  const pred = view.animals[atk.predator];
  const target = view.animals[atk.target];
  const traitOf = (cid: Cid) => target?.traits.find((x) => x.cid === cid)?.trait ?? view.links.find((l) => l.cid === cid)?.trait;
  const defs = legal.filter((i): i is Extract<Intent, { t: 'defend' }> => i.t === 'defend');
  const tails = defs.filter((i): i is Extract<Intent, { t: 'defend'; choice: 'tailLoss' }> => i.choice === 'tailLoss');
  const mimic = defs.some((i) => i.choice === 'mimicry');
  return (
    <>
      <div className="dp-head">
        <div className="dp-identity">
          {pred && <Avatar v={view} pid={pred.owner} size={44} me={props.me} />}
          <div className="dp-duel">
            {pred && <AnimalCard a={pred} view={view} label={label(pred.id)} size="sm" still />}
            <span className="dp-duel-arrow">➜</span>
            {target && <AnimalCard a={target} view={view} label={label(target.id)} size="sm" mine still />}
          </div>
        </div>
        <div className="dp-text">
          <div className="dp-turn-label">Твой выбор</div>
          <h2 className="dp-action">На тебя напали!</h2>
          <div className="dp-prompt">
            {label(atk.predator)} атакует {label(atk.target)}. Как защищаешься?
          </div>
        </div>
      </div>
      {props.clock && <div className="dp-countdown">{props.clock}</div>}
      <div className="dp-buttons">
        {defs.map((i, k) => {
          if (i.choice === 'running')
            return (
              <TraitButton key={k} trait="running" onClick={() => act(i)}>
                Бежать (4–6 — спасся)
              </TraitButton>
            );
          if (i.choice === 'mimicry')
            return (
              <button key={k} className="btn" onClick={() => act(i)}>
                <TraitIcon trait="mimicry" size={20} color="currentColor" /> Мимикрия → {label(i.redirect)}
              </button>
            );
          if (i.choice === 'tailLoss') {
            // each choice in the colour and with the picture of the trait it gives up
            const t = traitOf(i.card) ?? 'tailLoss';
            return (
              <TraitButton key={k} trait={t} onClick={() => act(i)} data-tip={TRAITS[t].text}>
                Отбросить «{TRAITS[t].name}»
              </TraitButton>
            );
          }
          if (i.choice === 'accept')
            return (
              <button key={k} className="btn secondary" onClick={() => act(i)}>
                Смириться
              </button>
            );
          return null;
        })}
      </div>
      {(mimic || tails.length > 0) && (
        <div className="dp-hint">
          {mimic ? 'Мимикрия: можно ткнуть в подсвеченное животное на столе. ' : ''}
          {tails.length > 0 ? 'Отбросив свойство, животное выживет, а хищник получит 1 синюю фишку.' : ''}
        </div>
      )}
    </>
  );
}
