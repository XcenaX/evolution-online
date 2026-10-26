// Full-screen zoom of a hand card (ЭСБМ zoom overlay): the card big, the ways to play it as big buttons.
import { motion } from 'motion/react';
import { CARD_DEFS, TRAITS, type Cid, type Intent, type PlayerView } from '@evo/engine';
import { director } from '../director/director';
import { CardFace } from './Cards';
import { cancel, select } from './select';

/** Play a hand card as one of its traits: a single possible target is played at once, otherwise pick on the table. */
export function chooseSide(cid: Cid, side: 0 | 1, legal: Intent[]) {
  const opts = legal.filter((i): i is Extract<Intent, { t: 'playTrait' }> => i.t === 'playTrait' && i.cid === cid && i.side === side);
  if (opts.length === 1 && opts[0].target2 === undefined) {
    cancel();
    director.send(opts[0]);
    return;
  }
  select({ kind: 'trait', cid, side });
}

export function CardPreview({ cid, view, legal }: { cid: Cid; view: PlayerView; legal: Intent[] }) {
  const def = CARD_DEFS[view.cards[cid]];
  if (!def) return null;
  const asAnimal = legal.find((i) => i.t === 'playAnimal' && i.cid === cid);
  const sideOk = (side: number) => legal.some((i) => i.t === 'playTrait' && i.cid === cid && i.side === side);
  const w = Math.min(360, window.innerWidth - 40, Math.round((window.innerHeight - 170) / 1.38));
  const any = !!asAnimal || def.traits.some((_, s) => sideOk(s));
  return (
    <motion.div className="zoom-backdrop" initial={{ opacity: 0 }} animate={{ opacity: 1 }} onClick={cancel} onContextMenu={(e) => (e.preventDefault(), cancel())}>
      <motion.div className="zoom-box" initial={{ scale: 0.85, y: 30 }} animate={{ scale: 1, y: 0 }} onClick={(e) => e.stopPropagation()}>
        <div className="zoom-card" style={{ width: w, height: Math.round(w * 1.38) }}>
          <CardFace def={view.cards[cid]} w={w} />
        </div>
        <div className="zoom-actions">
          {asAnimal && (
            <button className="btn" onClick={() => (cancel(), director.send(asAnimal))}>
              Сыграть животным
            </button>
          )}
          {def.traits.map((t, side) =>
            sideOk(side) ? (
              <button key={side} className="btn" onClick={() => chooseSide(cid, side as 0 | 1, legal)}>
                Как «{TRAITS[t].name}»
              </button>
            ) : null,
          )}
          <button className="btn secondary" onClick={cancel}>
            {any ? 'Отмена' : 'Закрыть'}
          </button>
        </div>
        {!any && <div className="zoom-hint">Сейчас эту карту сыграть нельзя</div>}
      </motion.div>
    </motion.div>
  );
}
