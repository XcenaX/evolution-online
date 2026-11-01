// The middle of the table: a big phase title, the deck and my discard, the food bank tray, the main action button
// and the turn queue (ЭСБМ Center + QueueBar).
import { Fragment, type ReactNode } from 'react';
import { AnimatePresence, motion } from 'motion/react';
import type { Intent, PlayerView } from '@evo/engine';
import { LizardBack, traitArt } from '../art/print';
import { DieFace, Token } from '../art/bits';
import { PLANT_DECK_ART, isPlants } from './plants';
import { TraitIcon } from '../art/traits';
import { director, useDirector, type PhaseShown } from '../director/director';
import { cancel, select, useSel } from './select';
import { colorOf } from './layout';
import { Avatar, turnQueue, whoName } from './players';
import { Banks, isContinents } from './Banks';

export const PHASE_TITLE: Record<PhaseShown, string> = {
  development: 'Фаза развития',
  food: 'Кормовая база',
  feeding: 'Фаза питания',
  extinction: 'Вымирание',
  growth: 'Фаза роста',
  gameOver: 'Конец игры',
};

export const PHASE_SHORT: Record<PhaseShown, string> = {
  development: 'Развитие',
  food: 'Кормовая база',
  feeding: 'Питание',
  extinction: 'Вымирание',
  growth: 'Рост',
  gameOver: 'Конец игры',
};

export function PhaseIcon({ phase, size = 20 }: { phase: PhaseShown; size?: number }) {
  if (phase === 'development' || phase === 'growth')
    return (
      <svg width={size} height={size} viewBox="0 0 24 24" aria-hidden>
        <path d="M12 21V11M12 11c0-4 3-7 8-7 0 5-3 7-8 7zM12 14c0-3-2-5-7-5 0 4 2 5 7 5z" fill="#8fe05a" stroke="#2c5a22" strokeWidth="1.2" />
      </svg>
    );
  if (phase === 'feeding' || phase === 'food') return <Token color="red" size={size} />;
  if (phase === 'extinction') return <TraitIcon trait="poisonous" size={size} color="#d9d2c0" />;
  return (
    <svg width={size} height={size} viewBox="0 0 24 24" aria-hidden>
      <path d="M6 3h12v4a6 6 0 0 1-12 0zM9 14h6l1 4H8zM6 20h12v2H6z" fill="#ffd23a" />
    </svg>
  );
}

export function QueueBar({ view, me }: { view: PlayerView; me: string }) {
  const items = turnQueue(view);
  if (!items.length) return null;
  const many = items.length > 5;
  return (
    <div className="queue-bar" aria-label="Очередь хода">
      <span className="queue-title">Очередь</span>
      {items.map((it, i) => (
        <Fragment key={it.pid}>
          {i > 0 && <span className="queue-sep">›</span>}
          <span className={`queue-item ${it.state} ${it.pid === me ? 'me' : ''}`} style={{ ['--pc' as string]: colorOf(view, it.pid) }} data-tip={`${whoName(view, it.pid, me)}: ${it.state === 'active' ? 'ходит сейчас' : it.state === 'done' ? 'пас' : `${it.rank}-й в очереди`}`}>
            <Avatar v={view} pid={it.pid} size={24} me={me} />
            <span className="queue-rank">{it.rank}</span>
            {(!many || it.pid === me || it.state === 'active') && <span className="queue-name">{it.pid === me ? 'ты' : whoName(view, it.pid, me)}</span>}
          </span>
        </Fragment>
      ))}
    </div>
  );
}

/**
 * Shells lying in the middle of the table after their animals died («Время летать»): a small sand card with the
 * count. On my feeding turn a click picks the animal to take one (a single choice is taken at once).
 */
export function Shells({ view }: { view: PlayerView }) {
  const legal = useDirector((s) => s.legal);
  const sel = useSel((s) => s.sel);
  const shells = view.shells ?? [];
  if (!shells.length) return null;
  const takes = legal.filter((i): i is Extract<Intent, { t: 'takeShell' }> => i.t === 'takeShell');
  const can = takes.length > 0;
  const on = sel.kind === 'shell';
  return (
    <button
      className={`shells ${can ? 'can' : ''} ${on ? 'on' : ''}`}
      data-shells
      data-tip={can ? 'Раковина ждёт хозяина: вместо взятия еды переложи её на своё животное' : 'Раковины ждут хозяина: любой может взять одну вместо еды в свой ход'}
      onClick={(e) => {
        e.stopPropagation();
        if (!can) return;
        if (on) return cancel();
        // one shell card is as good as another: offer the animals for the first one
        const card = takes[0].card;
        const mine = takes.filter((i) => i.card === card);
        if (mine.length === 1) {
          cancel();
          director.send(mine[0]);
        } else select({ kind: 'shell', card });
      }}
    >
      <img src={traitArt('shell')} alt="" draggable={false} />
      <span className="shells-text">
        <small>Раковина</small>
        <b>×{shells.length}</b>
      </span>
    </button>
  );
}

/** The plant deck (phones): new plants come from here. */
function PlantPile({ view }: { view: PlayerView }) {
  const n = view.plants?.deckCount ?? 0;
  return (
    <div className="pile" data-plant-deck data-tip={`В колоде растений ${n} карт`}>
      <div className="pile-card plant-pile">{n > 0 ? <img src={PLANT_DECK_ART} alt="" draggable={false} /> : <span className="pile-hole" />}</div>
      <div className="pile-text">
        <span className="pile-name">Растения</span>
        <span className="pile-count">{n}</span>
      </div>
    </div>
  );
}

/** The centre on the table (phones): `inline` puts the queue into the same row (it wraps under when the row is full). */
export function Center(props: { view: PlayerView; phase: PhaseShown; me: string; compact?: boolean; inline?: boolean; action?: ReactNode }) {
  const { view, phase } = props;
  const food = view.feeding.food;
  const feedingLike = phase === 'feeding' || phase === 'food' || phase === 'extinction';
  const shown = Math.min(food, 24);
  const mine = view.players.find((p) => p.id === props.me);
  return (
    <div className={`center ${props.compact ? 'compact' : ''}`}>
      <div className="center-row">
        <div className="center-head">
          <div className="center-title">{PHASE_TITLE[phase]}</div>
          <div className="center-sub">
            Ход {view.turn}
            {view.lastTurn && view.phase !== 'gameOver' && <em> · последний!</em>}
          </div>
        </div>
        <div className="piles">
          <div className="pile" data-deck data-tip={`В колоде ${view.deckCount} карт`}>
            <div className="pile-card">
              {view.deckCount > 0 ? (
                <>
                  {view.deckCount > 12 && (
                    <span className="pile-under">
                      <LizardBack />
                    </span>
                  )}
                  <span className="pile-top">
                    <LizardBack />
                  </span>
                </>
              ) : (
                <span className="pile-hole" />
              )}
            </div>
            <div className="pile-text">
              <span className="pile-name">Колода</span>
              <span className="pile-count">{view.deckCount}</span>
            </div>
          </div>
          {isPlants(view) && <PlantPile view={view} />}
          {mine && (
            <div className="pile" data-discard={props.me} data-tip="Твой сброс: при равных очках побеждает тот, у кого он больше">
              <div className="pile-card">
                {mine.discardCount > 0 ? (
                  <span className="pile-top">
                    <LizardBack />
                  </span>
                ) : (
                  <span className="pile-hole" />
                )}
              </div>
              <div className="pile-text">
                <span className="pile-name">Сброс</span>
                <span className="pile-count">{mine.discardCount}</span>
              </div>
            </div>
          )}
        </div>

        {isContinents(view) ? (
          <Banks view={view} size="phone" />
        ) : isPlants(view) ? null : (
        <div className={`bank ${feedingLike ? 'on' : 'off'}`} data-bank data-tip={`Кормовая база: ${food}`}>
          <div className="bank-title">Кормовая база</div>
          <div className="bank-body">
            <div className="bank-tokens">
              <AnimatePresence>
                {Array.from({ length: shown }, (_, i) => (
                  <motion.span
                    key={i}
                    className="bank-token"
                    initial={{ scale: 0, y: -14, opacity: 0 }}
                    animate={{ scale: 1, y: 0, opacity: 1 }}
                    exit={{ scale: 0, opacity: 0 }}
                    transition={{ delay: Math.min(0.6, i * 0.03), type: 'spring', stiffness: 420, damping: 20 }}
                  >
                    <Token color="red" size={props.compact ? 14 : 19} />
                  </motion.span>
                ))}
              </AnimatePresence>
              {food === 0 && <span className="bank-empty">{feedingLike ? 'пусто' : 'наполнится в питание'}</span>}
            </div>
            <div className="bank-side">
              <b className="bank-count">{food}</b>
              {feedingLike && view.feeding.dice.length > 0 && (
                <span className="bank-dice" data-tip={`Кубики: ${view.feeding.dice.join(' + ')}`}>
                  {view.feeding.dice.map((d, i) => (
                    <DieFace key={i} value={d} size={props.compact ? 14 : 18} />
                  ))}
                </span>
              )}
            </div>
          </div>
        </div>
        )}
        <Shells view={view} />
        {props.action && <div className="center-act">{props.action}</div>}
        {props.inline && <QueueBar view={view} me={props.me} />}
      </div>
      {!props.inline && <QueueBar view={view} me={props.me} />}
    </div>
  );
}

/**
 * The centre in the top bar (a computer): the deck and my discard, the food bank with its cubes and dice, and the
 * turn queue — where the status line used to be, so the whole table is free for the animals.
 */
export function CenterBar({ view, me, banks = true }: { view: PlayerView; me: string; banks?: boolean }) {
  const food = view.feeding.food;
  const mine = view.players.find((p) => p.id === me);
  const feedingLike = view.phase === 'feeding';
  const shown = Math.min(food, 14);
  const items = turnQueue(view);
  return (
    <div className="tb-center">
      <div className="tbc-piles">
        <span className="tbc-pile" data-deck data-tip={`В колоде ${view.deckCount} карт`}>
          <span className="tbc-card">{view.deckCount > 0 ? <LizardBack /> : <span className="pile-hole" />}</span>
          <span className="tbc-pile-text">
            <small>Колода</small>
            <b>{view.deckCount}</b>
          </span>
        </span>
        {mine && (
          <span className="tbc-pile" data-discard={me} data-tip="Твой сброс: при равных очках побеждает тот, у кого он больше">
            <span className="tbc-card">{mine.discardCount > 0 ? <LizardBack /> : <span className="pile-hole" />}</span>
            <span className="tbc-pile-text">
              <small>Сброс</small>
              <b>{mine.discardCount}</b>
            </span>
          </span>
        )}
        {isPlants(view) && (
          <span className="tbc-pile" data-plant-deck data-tip={`В колоде растений ${view.plants?.deckCount ?? 0} карт`}>
            <span className="tbc-card plant-pile">{view.plants?.deckCount ? <img src={PLANT_DECK_ART} alt="" draggable={false} /> : <span className="pile-hole" />}</span>
            <span className="tbc-pile-text">
              <small>Растения</small>
              <b>{view.plants?.deckCount ?? 0}</b>
            </span>
          </span>
        )}
      </div>
      {isContinents(view) ? (
        banks && <Banks view={view} size="bar" />
      ) : isPlants(view) ? null : (
      <div className={`tbc-bank bank ${feedingLike ? 'on' : 'off'}`} data-bank data-tip={`Кормовая база: ${food}`}>
        <small className="tbc-bank-title">Кормовая база</small>
        <span className="bank-tokens">
          <AnimatePresence>
            {Array.from({ length: shown }, (_, i) => (
              <motion.span key={i} className="bank-token" initial={{ scale: 0, opacity: 0 }} animate={{ scale: 1, opacity: 1 }} exit={{ scale: 0, opacity: 0 }} transition={{ delay: Math.min(0.5, i * 0.03), type: 'spring', stiffness: 420, damping: 20 }}>
                <Token color="red" size={13} />
              </motion.span>
            ))}
          </AnimatePresence>
          {food === 0 && <span className="bank-empty">{feedingLike ? 'пусто' : 'в питание'}</span>}
          {food > shown && <span className="tbc-more">+{food - shown}</span>}
        </span>
        <b className="bank-count">{food}</b>
        {feedingLike && view.feeding.dice.length > 0 && (
          <span className="bank-dice" data-tip={`Кубики: ${view.feeding.dice.join(' + ')}`}>
            {view.feeding.dice.map((d, i) => (
              <DieFace key={i} value={d} size={13} />
            ))}
          </span>
        )}
      </div>
      )}
      <Shells view={view} />
      {items.length > 0 && (
        <div className="tbc-queue" aria-label="Очередь хода">
          <small>Очередь</small>
          {items.map((it) => (
            <span key={it.pid} className={`tbc-q ${it.state} ${it.pid === me ? 'me' : ''}`} style={{ ['--pc' as string]: colorOf(view, it.pid) }} data-tip={`${it.rank}. ${whoName(view, it.pid, me)}: ${it.state === 'active' ? 'ходит сейчас' : it.state === 'done' ? 'пас' : 'ждёт'}`}>
              <Avatar v={view} pid={it.pid} size={24} me={me} />
              <span className="queue-rank">{it.rank}</span>
              {it.state === 'active' && <span className="tbc-q-name">{it.pid === me ? 'ты' : whoName(view, it.pid, me)}</span>}
            </span>
          ))}
        </div>
      )}
    </div>
  );
}
