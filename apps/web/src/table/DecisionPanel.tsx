// Docked panel above the hand: what is possible / required right now, and the buttons for it.
import type { ReactNode } from 'react';
import { AnimatePresence, motion } from 'motion/react';
import { CARD_DEFS, TRAITS, type Cid, type GameEvent, type Intent, type PlayerView } from '@evo/engine';
import { TraitIcon } from '../art/traits';
import { director, useDirector } from '../director/director';
import { describe } from '../text';
import { AnimalCard } from './AnimalCard';
import { ClockBar, type MoveClock } from './Clock';
import { cancel, type Selection } from './select';

interface Props {
  view: PlayerView;
  legal: Intent[];
  sel: Selection;
  me: string;
  idle: boolean;
  /** Online: whose move clock is running. */
  clock?: MoveClock | null;
  onShowResult(): void;
}

export function DecisionPanel(p: Props) {
  const current = useDirector((s) => s.current);
  const labels = useDirector((s) => s.labels);
  const { view, legal, sel, idle } = p;
  const name = (pid: string) => (pid === p.me ? 'Вы' : view.players.find((x) => x.id === pid)?.name ?? pid);
  const label = (cid: Cid) => labels[cid] ?? 'животное';
  const act = (i: Intent) => {
    cancel();
    director.send(i);
  };

  let tone: 'me' | 'must' | 'wait' | 'watch' | 'end' = 'wait';
  let hint: ReactNode = '';
  let buttons: ReactNode = null;
  let key = 'wait';
  // the clock runs after the animations, so it is shown only when the table has caught up
  const clockEl = idle && p.clock && view.phase !== 'gameOver' ? <ClockBar clock={p.clock} mine={p.clock.pid === p.me} /> : null;

  if (!idle) {
    tone = 'watch';
    key = 'watch';
    hint = current ? <WatchLine e={current} view={view} /> : 'Смотрим…';
  } else if (view.phase === 'gameOver') {
    tone = 'end';
    key = 'end';
    hint = 'Игра окончена.';
    buttons = (
      <button className="btn gold" onClick={p.onShowResult}>
        Итоги
      </button>
    );
  } else if (!legal.length) {
    key = 'wait';
    if (view.pending) hint = `${name(view.pending.who)} решает, как защищаться…`;
    else hint = `${view.phase === 'development' ? 'Развитие' : 'Питание'}: ходит ${name(view.players[view.current].id)}…`;
  } else if (legal.some((i) => i.t === 'defend')) {
    return <DefensePanel view={view} legal={legal} label={label} act={act} clock={clockEl} />;
  } else if (view.phase === 'development') {
    tone = 'me';
    const pass = legal.find((i) => i.t === 'pass');
    if (sel.kind === 'trait') {
      const t = CARD_DEFS[view.cards[sel.cid]].traits[sel.side]!;
      const d = TRAITS[t];
      key = `trait-${sel.cid}-${sel.side}-${sel.first ?? ''}`;
      const what = d.pair
        ? sel.first === undefined
          ? t === 'symbiosis'
            ? 'выберите симбионта — того, кто защищает'
            : 'выберите первое животное пары'
          : `теперь второе животное (первое — ${label(sel.first)})`
        : d.hostile
          ? 'выберите чужое животное'
          : 'выберите своё животное';
      hint = (
        <>
          <TraitIcon trait={t} size={20} /> «{d.name}»: {what}
        </>
      );
      buttons = (
        <button className="btn ghost" onClick={cancel}>
          Отмена
        </button>
      );
    } else if (sel.kind === 'card') {
      key = 'card';
      hint = 'Нажмите на половину карты или «Животным»';
      buttons = (
        <button className="btn ghost" onClick={cancel}>
          Отмена
        </button>
      );
    } else {
      key = 'dev';
      hint = 'Ваш ход: сыграйте карту из руки — животным или свойством. Или пас.';
      buttons = pass && (
        <button className="btn" onClick={() => act(pass)}>
          Пас
        </button>
      );
    }
  } else {
    // feeding
    tone = 'me';
    const end = legal.find((i) => i.t === 'endTurn');
    const must = !end;
    const endBtn = end && (
      <button className="btn gold big" onClick={() => act(end)}>
        Завершить ход
      </button>
    );
    if (sel.kind === 'attack' || sel.kind === 'piracy') {
      key = sel.kind;
      hint = sel.kind === 'attack' ? `Кого атакует ${label(sel.predator)}? Цели подсвечены` : `У кого крадёт ${label(sel.pirate)}? Цели подсвечены`;
      buttons = (
        <button className="btn ghost" onClick={cancel}>
          Отмена
        </button>
      );
    } else if (sel.kind === 'animal') {
      key = `animal-${sel.id}`;
      hint = `${label(sel.id)}: выберите действие на карте`;
      buttons = (
        <>
          <button className="btn ghost" onClick={cancel}>
            Отмена
          </button>
          {endBtn}
        </>
      );
    } else if (must) {
      tone = 'must';
      key = 'must';
      hint = (
        <>
          <b>Нужно взять еду:</b> нажмите на своё животное → «Еда»
        </>
      );
    } else {
      key = 'feed';
      hint = view.feeding.mainDone ? 'Основное действие сделано. Можно применить свойства или завершить ход.' : 'Нажмите на своё животное: еда, охота, свойства.';
      buttons = endBtn;
    }
  }

  return (
    <div className={`dp tone-${tone}`}>
      <AnimatePresence mode="wait" initial={false}>
        <motion.div key={key} className="dp-row" initial={{ opacity: 0, y: 6 }} animate={{ opacity: 1, y: 0 }} exit={{ opacity: 0, y: -6 }} transition={{ duration: 0.15 }}>
          <div className="dp-hint">{hint}</div>
          {clockEl}
          {buttons && <div className="dp-buttons">{buttons}</div>}
        </motion.div>
      </AnimatePresence>
    </div>
  );
}

function WatchLine({ e, view }: { e: GameEvent; view: PlayerView }) {
  const labels = useDirector((s) => s.labels);
  const me = useDirector((s) => s.me);
  const line = describe(e, {
    who: (pid) => (pid === me ? 'Вы' : view.players.find((x) => x.id === pid)?.name ?? pid),
    an: (cid) => labels[cid] ?? 'животное',
  });
  return <span className="dp-watch">{line?.text ?? '…'}</span>;
}

function DefensePanel(props: { view: PlayerView; legal: Intent[]; label: (c: Cid) => string; act: (i: Intent) => void; clock: ReactNode }) {
  const { view, legal, label, act } = props;
  const atk = view.pending!.attack;
  const pred = view.animals[atk.predator];
  const target = view.animals[atk.target];
  const traitOf = (cid: Cid) => target?.traits.find((x) => x.cid === cid)?.trait ?? view.links.find((l) => l.cid === cid)?.trait;
  const defs = legal.filter((i): i is Extract<Intent, { t: 'defend' }> => i.t === 'defend');
  const tails = defs.filter((i): i is Extract<Intent, { t: 'defend'; choice: 'tailLoss' }> => i.choice === 'tailLoss');
  const mimic = defs.some((i) => i.choice === 'mimicry');
  return (
    <div className="dp tone-must defense">
      <div className="dp-defense">
        <div className="dp-duel">
          {pred && <AnimalCard a={pred} view={view} label={label(pred.id)} compact />}
          <span className="dp-duel-arrow">➜</span>
          {target && <AnimalCard a={target} view={view} label={label(target.id)} compact />}
        </div>
        <div className="dp-defense-main">
          <div className="dp-defense-head">
            <b>{label(atk.predator)}</b> нападает на <b>{label(atk.target)}</b>! Как защищаемся?
            {mimic && <span className="dp-note"> Мимикрия: можно нажать на подсвеченное животное.</span>}
          </div>
          {props.clock}
          <div className="dp-buttons wrap">
            {defs.map((i, k) => {
              if (i.choice === 'running')
                return (
                  <button key={k} className="btn" onClick={() => act(i)}>
                    <TraitIcon trait="running" size={18} color="currentColor" /> Бежать (4–6 — спасся)
                  </button>
                );
              if (i.choice === 'mimicry')
                return (
                  <button key={k} className="btn" onClick={() => act(i)}>
                    <TraitIcon trait="mimicry" size={18} color="currentColor" /> Мимикрия → {label(i.redirect)}
                  </button>
                );
              if (i.choice === 'accept')
                return (
                  <button key={k} className="btn ghost" onClick={() => act(i)}>
                    Смириться
                  </button>
                );
              return null;
            })}
          </div>
          {tails.length > 0 && (
            <div className="dp-tails">
              <span className="dp-tails-label">
                <TraitIcon trait="tailLoss" size={16} /> Отбросить:
              </span>
              {tails.map((i) => {
                const t = traitOf(i.card);
                return (
                  <button key={i.card} className="btn small tail" onClick={() => act(i)} data-tip={t ? TRAITS[t].text : undefined}>
                    {t && <TraitIcon trait={t} size={14} color="currentColor" />} {t ? TRAITS[t].name : '?'}
                  </button>
                );
              })}
            </div>
          )}
        </div>
      </div>
    </div>
  );
}
