// Big preview of a hand card: click a half to play that trait, or play the card as an animal.
import { motion } from 'motion/react';
import { CARD_DEFS, TRAITS, type Cid, type Intent, type PlayerView } from '@evo/engine';
import { AnimalArt } from '../art/animals';
import { director } from '../director/director';
import { BigTrait } from './Cards';
import { cancel, select } from './select';

export function CardPreview({ cid, view, legal }: { cid: Cid; view: PlayerView; legal: Intent[] }) {
  const def = CARD_DEFS[view.cards[cid]];
  if (!def) return null;
  const asAnimal = legal.find((i) => i.t === 'playAnimal' && i.cid === cid);
  const sideOk = (side: number) => legal.some((i) => i.t === 'playTrait' && i.cid === cid && i.side === side);
  const choose = (side: 0 | 1) => {
    const opts = legal.filter((i): i is Extract<Intent, { t: 'playTrait' }> => i.t === 'playTrait' && i.cid === cid && i.side === side);
    // a single possible target: play it right away
    if (opts.length === 1 && opts[0].target2 === undefined) {
      cancel();
      director.send(opts[0]);
      return;
    }
    select({ kind: 'trait', cid, side });
  };
  return (
    <motion.div className="preview-veil" initial={{ opacity: 0 }} animate={{ opacity: 1 }} onClick={cancel} onContextMenu={(e) => (e.preventDefault(), cancel())}>
      <motion.div className="preview" initial={{ scale: 0.8, y: 30 }} animate={{ scale: 1, y: 0 }} onClick={(e) => e.stopPropagation()}>
        <div className="preview-title">Как сыграть карту?</div>
        <div className="preview-halves">
          {def.traits.map((t, side) => {
            const ok = sideOk(side);
            return (
              <button key={side} className={`preview-half ${ok ? '' : 'no'}`} disabled={!ok} onClick={() => choose(side as 0 | 1)}>
                <BigTrait trait={t} />
                <span className="preview-why">{ok ? (TRAITS[t].pair ? 'Свойством на пару своих животных' : TRAITS[t].hostile ? 'Свойством на чужое животное' : 'Свойством на своё животное') : 'Сейчас некуда положить'}</span>
              </button>
            );
          })}
          <button className="preview-half animal" disabled={!asAnimal} onClick={() => asAnimal && (cancel(), director.send(asAnimal))}>
            <div className="preview-animal">
              <AnimalArt cid={cid} className="a-svg" />
            </div>
            <span className="preview-animal-name">Животным</span>
            <span className="preview-why">Рубашкой вверх — новое животное</span>
          </button>
        </div>
        <button className="btn ghost" onClick={cancel}>
          Отмена
        </button>
      </motion.div>
    </motion.div>
  );
}
