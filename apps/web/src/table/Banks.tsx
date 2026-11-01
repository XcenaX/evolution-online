// «Континенты»: every location has its own food bank — Laurasia (the coloured die), Gondwana (white dice) and the
// Ocean (a fixed number of tokens). Three small trays in the top bar (computer) or the centre (phone), each with its
// cubes, the count and the dice that made it; the location the current sub-turn is played in is lit.
import { AnimatePresence, motion } from 'motion/react';
import { CONTINENTS_FOOD, LOCS, LOC_NAMES, type Loc, type PlayerView } from '@evo/engine';
import { DieFace, Token } from '../art/bits';
import { isPlants } from './plants';
import { plural } from '../text';

/** Is this a game with the Continents (locations, three banks)? */
export const isContinents = (v: { sets?: string[] }) => (v.sets ?? []).includes('continents');

/** «в Лавразии» — where something happens. */
export const LOC_IN: Record<Loc, string> = { laurasia: 'в Лавразии', gondwana: 'в Гондване', ocean: 'в Океане' };
/** «в Лавразию» — where something goes. */
export const LOC_TO: Record<Loc, string> = { laurasia: 'в Лавразию', gondwana: 'в Гондвану', ocean: 'в Океан' };

/** How a location's food is made for `n` players: «кубик + 2», «2 кубика», «5». */
export function bankRule(n: number, loc: Loc): { dice: number; bonus: number; text: string } {
  const t = CONTINENTS_FOOD[Math.max(2, Math.min(8, n))];
  if (loc === 'ocean') return { dice: 0, bonus: t.ocean, text: `${t.ocean}` };
  const [dice, bonus] = t[loc];
  const d = dice === 1 ? 'кубик' : `${dice} ${plural(dice, 'кубик', 'кубика', 'кубиков')}`;
  return { dice, bonus, text: bonus ? `${d} + ${bonus}` : d };
}

/** The dice that went to a location (Laurasia's coloured ones first in `feeding.dice`). */
export function diceOf(v: PlayerView, loc: Loc): number[] {
  if (loc === 'ocean') return [];
  const at = v.feeding.diceAt;
  if (at) return at[loc];
  return [];
}

/** One location's tray. `size`: 'bar' — the top bar, 'phone' — the centre on a phone. */
export function Bank({ view, loc, size }: { view: PlayerView; loc: Loc; size: 'bar' | 'phone' }) {
  const feeding = view.phase === 'feeding';
  const food = view.feeding.banks?.[loc] ?? 0;
  const max = size === 'bar' ? 5 : 4;
  const shown = Math.min(food, max);
  const dice = feeding ? diceOf(view, loc) : [];
  const here = feeding && view.feeding.loc === loc;
  const rule = bankRule(view.players.length, loc);
  const tip = `${LOC_NAMES[loc]}: ${food} ${plural(food, 'фишка', 'фишки', 'фишек')} еды${feeding ? '' : ' — наполнится в питание'} · ${rule.text}${loc === 'laurasia' ? ' (цветной кубик)' : ''}`;
  const tok = size === 'bar' ? 12 : 12;
  return (
    <div className={`lbank loc-${loc} ${feeding ? 'on' : 'off'} ${here ? 'here' : ''}`} data-bank-loc={loc} data-tip={tip}>
      <small className="lbank-name">{LOC_NAMES[loc]}</small>
      <span className="lbank-body">
        <span className="bank-tokens">
          <AnimatePresence>
            {Array.from({ length: shown }, (_, i) => (
              <motion.span key={i} className="bank-token" initial={{ scale: 0, opacity: 0 }} animate={{ scale: 1, opacity: 1 }} exit={{ scale: 0, opacity: 0 }} transition={{ delay: Math.min(0.5, i * 0.04), type: 'spring', stiffness: 420, damping: 20 }}>
                <Token color="red" size={tok} />
              </motion.span>
            ))}
          </AnimatePresence>
          {food > shown && <span className="lbank-more">+{food - shown}</span>}
        </span>
        <b className="bank-count">{feeding || food ? food : '–'}</b>
        {dice.length > 0 && (
          <span className="bank-dice">
            {dice.map((d, i) => (
              <DieFace key={i} value={d} size={size === 'bar' ? 12 : 12} tone={loc === 'laurasia' ? 'red' : 'light'} />
            ))}
          </span>
        )}
      </span>
    </div>
  );
}

/** The one food bank of a game without locations, in the head of the row table. */
export function FoodBank({ view }: { view: PlayerView }) {
  const feeding = view.phase === 'feeding';
  const food = view.feeding.food;
  const shown = Math.min(food, 16);
  const dice = feeding ? view.feeding.dice : [];
  return (
    <div className={`lbank loc-all ${feeding ? 'on' : 'off'}`} data-bank data-tip={`Кормовая база: ${food}`}>
      <small className="lbank-name">Кормовая база</small>
      <span className="lbank-body">
        <span className="bank-tokens">
          <AnimatePresence>
            {Array.from({ length: shown }, (_, i) => (
              <motion.span key={i} className="bank-token" initial={{ scale: 0, opacity: 0 }} animate={{ scale: 1, opacity: 1 }} exit={{ scale: 0, opacity: 0 }} transition={{ delay: Math.min(0.5, i * 0.03), type: 'spring', stiffness: 420, damping: 20 }}>
                <Token color="red" size={12} />
              </motion.span>
            ))}
          </AnimatePresence>
          {food > shown && <span className="lbank-more">+{food - shown}</span>}
        </span>
        <b className="bank-count">{feeding || food ? food : '–'}</b>
        {dice.length > 0 && (
          <span className="bank-dice" data-tip={`Кубики: ${dice.join(' + ')}`}>
            {dice.map((d, i) => (
              <DieFace key={i} value={d} size={12} />
            ))}
          </span>
        )}
      </span>
    </div>
  );
}

/** The three banks side by side (`data-bank` on the group: effects that only know «the food bank» land here).
 *  With the Plants the food of the continents lies on plants: only the Ocean keeps its bank. */
export function Banks({ view, size }: { view: PlayerView; size: 'bar' | 'phone' }) {
  return (
    <div className={`lbanks ${size}`} data-bank>
      {(isPlants(view) ? (['ocean'] as Loc[]) : LOCS).map((loc) => (
        <Bank key={loc} view={view} loc={loc} size={size} />
      ))}
    </div>
  );
}
