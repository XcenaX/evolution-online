// The middle of the table: deck, food bank, dice, phase plate and whose move it is.
import { AnimatePresence, motion } from 'motion/react';
import type { PlayerView } from '@evo/engine';
import { CardBack } from '../art/animals';
import { DieFace, Token } from '../art/bits';
import { TraitIcon } from '../art/traits';
import type { PhaseShown } from '../director/director';
import { colorOf } from './layout';

const PHASE_NAME: Record<PhaseShown, string> = {
  development: 'Развитие',
  food: 'Кормовая база',
  feeding: 'Питание',
  extinction: 'Вымирание',
  gameOver: 'Конец игры',
};

export function PhaseIcon({ phase, size = 20 }: { phase: PhaseShown; size?: number }) {
  if (phase === 'development')
    return (
      <svg width={size} height={size} viewBox="0 0 24 24" aria-hidden>
        <path d="M12 21V11M12 11c0-4 3-7 8-7 0 5-3 7-8 7zM12 14c0-3-2-5-7-5 0 4 2 5 7 5z" fill="#7fd66b" stroke="#2c5a22" strokeWidth="1.2" />
      </svg>
    );
  if (phase === 'feeding' || phase === 'food') return <Token color="red" size={size} />;
  if (phase === 'extinction') return <TraitIcon trait="poisonous" size={size} color="#d9d2c0" />;
  return (
    <svg width={size} height={size} viewBox="0 0 24 24" aria-hidden>
      <path d="M6 3h12v4a6 6 0 0 1-12 0zM9 14h6l1 4H8zM6 20h12v2H6z" fill="#f0b429" />
    </svg>
  );
}

export function Center(props: { view: PlayerView; phase: PhaseShown; actor: string | null; me: string; idle: boolean; compact?: boolean }) {
  const { view, phase } = props;
  const food = view.feeding.food;
  const feedingLike = phase === 'feeding' || phase === 'food' || phase === 'extinction';
  const shown = Math.min(food, 30);
  const actorName = props.actor ? (props.actor === props.me ? 'Ваш ход!' : `Ходит ${view.players.find((p) => p.id === props.actor)?.name ?? ''}`) : '';
  return (
    <div className={`center ${props.compact ? 'compact' : ''}`} data-center>
      <div className="deck" data-deck data-tip={`В колоде ${view.deckCount}`}>
        <div className="deck-pile">
          {view.deckCount > 0 ? (
            [0, 1, 2].slice(0, Math.min(3, Math.ceil(view.deckCount / 10))).map((i) => (
              <span key={i} className="deck-card" style={{ ['--i' as string]: i }}>
                <CardBack className="card-back-svg" />
              </span>
            ))
          ) : (
            <span className="deck-empty">пусто</span>
          )}
        </div>
        <div className="deck-count">
          <b>{view.deckCount}</b>
          <small>колода</small>
        </div>
      </div>

      <div className={`bank ${feedingLike ? 'on' : 'off'}`} data-bank data-tip={`Кормовая база: ${food}`}>
        <div className="bank-title">Кормовая база</div>
        <div className="bank-tokens">
          <AnimatePresence>
            {Array.from({ length: shown }, (_, i) => (
              <motion.span
                key={i}
                className="bank-token"
                initial={{ scale: 0, y: -14, opacity: 0 }}
                animate={{ scale: 1, y: 0, opacity: 1 }}
                exit={{ scale: 0, opacity: 0 }}
                transition={{ delay: Math.min(0.6, (i % 30) * 0.03), type: 'spring', stiffness: 420, damping: 20 }}
              >
                <Token color="red" size={props.compact ? 14 : 18} />
              </motion.span>
            ))}
          </AnimatePresence>
          {food === 0 && <span className="bank-empty">{feedingLike ? 'пусто' : '—'}</span>}
        </div>
        <div className="bank-foot">
          {food > shown && <span className="bank-more">+{food - shown}</span>}
          {feedingLike && view.feeding.dice.length > 0 && (
            <span className="bank-dice" data-tip={`Кубики: ${view.feeding.dice.join(' + ')}`}>
              {view.feeding.dice.map((d, i) => (
                <DieFace key={i} value={d} size={props.compact ? 14 : 18} />
              ))}
            </span>
          )}
          <b className="bank-count">{food}</b>
        </div>
      </div>

      <div className="phase-plate">
        <div className="phase-row">
          <PhaseIcon phase={phase} />
          <span className="phase-name">{PHASE_NAME[phase]}</span>
        </div>
        <div className="phase-turn">
          Ход {view.turn}
          {view.lastTurn && view.phase !== 'gameOver' && <span className="phase-last"> · последний</span>}
        </div>
        {actorName && (
          <div className={`phase-actor ${props.actor === props.me ? 'me' : ''}`} style={{ ['--pc' as string]: colorOf(view, props.actor!) }}>
            {actorName}
          </div>
        )}
      </div>
    </div>
  );
}
