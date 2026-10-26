// «Части»: which card sets make the deck — the base set (always), the gift cards, «Время летать»; the Continents
// expansion is announced but not playable yet. Used by the start menu and by the host in the online lobby.
import { SETS, type CardSet } from '@evo/engine';
import { traitArt } from '../art/print';
import type { TraitId } from '@evo/engine';
import './sets.css';

const PARTS: { set: CardSet; cards: number; art: TraitId; note: string }[] = [
  { set: 'base', cards: 84, art: 'carnivorous', note: 'всегда в колоде' },
  { set: 'gift', cards: 18, art: 'rStrategy', note: 'Пугливое, r-Стратегия, Теплокровность' },
  { set: 'fly', cards: 42, art: 'flight', note: 'Засада, Полёт, Раковина, Удильщик…' },
];

/** Keep only known sets, always with the base one, in the order of the box. */
export function normalSets(sets: unknown): CardSet[] {
  const list = Array.isArray(sets) ? sets : [];
  return PARTS.map((p) => p.set).filter((s) => s === 'base' || list.includes(s));
}

export const cardsIn = (sets: CardSet[]) => PARTS.filter((p) => sets.includes(p.set)).reduce((n, p) => n + p.cards, 0);

export function SetPicker({ sets, onChange, readOnly = false }: { sets: CardSet[]; onChange?: (s: CardSet[]) => void; readOnly?: boolean }) {
  const toggle = (s: CardSet) => {
    if (readOnly || s === 'base' || !onChange) return;
    onChange(normalSets(sets.includes(s) ? sets.filter((x) => x !== s) : [...sets, s]));
  };
  const extra = sets.some((s) => s !== 'base');
  return (
    <div className={`sets ${readOnly ? 'ro' : ''}`}>
      <div className="sets-chips" role="group" aria-label="Части">
        {PARTS.map((p) => {
          const on = sets.includes(p.set);
          const fixed = p.set === 'base';
          return (
            <button
              key={p.set}
              type="button"
              className={`set-chip ${on ? 'on' : ''} ${fixed ? 'fixed' : ''} set-${p.set}`}
              aria-pressed={on}
              disabled={readOnly || fixed}
              onClick={() => toggle(p.set)}
              title={p.note}
            >
              <span className="set-box" aria-hidden>
                {on ? '✓' : ''}
              </span>
              <img src={traitArt(p.art)} alt="" draggable={false} />
              <span className="set-text">
                <b>{SETS[p.set]}</b>
                <small>
                  {p.cards} карт · {p.note}
                </small>
              </span>
            </button>
          );
        })}
        <button type="button" className="set-chip soon" disabled title="Дополнение «Континенты» ещё не готово">
          <span className="set-box" aria-hidden />
          <span className="set-text">
            <b>Континенты</b>
            <small>скоро</small>
          </span>
        </button>
      </div>
      <p className="sets-hint">
        В колоде {cardsIn(sets)} карт.
        {extra ? ' С дополнениями вдвоём-втроём партия длинная — правила советуют играть половиной колоды.' : ''}
      </p>
    </div>
  );
}

/** The active parts as small tags (the table header, the game over window, the lobby for guests). */
export function SetTags({ sets }: { sets: CardSet[] }) {
  return (
    <span className="sets-tags">
      {normalSets(sets).map((s) => (
        <span key={s} className={`sets-tag ${s}`}>
          {SETS[s]}
        </span>
      ))}
    </span>
  );
}
