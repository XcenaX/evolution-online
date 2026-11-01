// «Части»: which card sets make the deck — the base set (always), the gift cards, «Время летать», «Континенты», «Растения» —
// how long the game is (the full deck or half of every kind of card) and the gambler mode (lots of Anglerfish).
// Used by the start menu and by the host in the online lobby.
import { GAMBLER_ANGLERS, SETS, buildDeck, deckForGame, type CardSet } from '@evo/engine';
import { traitArt } from '../art/print';
import { plural } from '../text';
import type { TraitId } from '@evo/engine';
import './sets.css';

const PARTS: { set: CardSet; cards: number; art: TraitId | string; note: string }[] = [
  { set: 'base', cards: 84, art: 'carnivorous', note: 'всегда в колоде' },
  { set: 'gift', cards: 18, art: 'rStrategy', note: 'Пугливое, r-Стратегия, Теплокровность' },
  { set: 'fly', cards: 42, art: 'flight', note: 'Засада, Полёт, Раковина, Удильщик…' },
  { set: 'continents', cards: 42, art: 'migration', note: 'Лавразия, Гондвана, Океан · по 10 карт' },
  { set: 'plants', cards: 36, art: '/cards/plants/art/perennial.png', note: 'Еда на растениях вместо кубиков · по 8 карт' },
];

/** Keep only known sets, always with the base one, in the order of the box. */
export function normalSets(sets: unknown): CardSet[] {
  const list = Array.isArray(sets) ? sets : [];
  return PARTS.map((p) => p.set).filter((s) => s === 'base' || list.includes(s));
}

/** The gambler plays with the Anglerfish of «Время летать»: turning the mode on brings that part in. */
export const withGambler = (sets: CardSet[], gambler: boolean): CardSet[] => (gambler ? normalSets([...sets, 'fly']) : sets);

export const cardsIn = (sets: CardSet[], o: { short?: boolean; gambler?: boolean } = {}) => buildDeck(deckForGame(sets, o)).length;

const cards = (n: number) => `${n} ${plural(n, 'карта', 'карты', 'карт')}`;

export function SetPicker({
  sets,
  onChange,
  short = false,
  onShort,
  gambler = false,
  onGambler,
  readOnly = false,
}: {
  sets: CardSet[];
  onChange?: (s: CardSet[]) => void;
  short?: boolean;
  onShort?: (short: boolean) => void;
  gambler?: boolean;
  onGambler?: (gambler: boolean) => void;
  readOnly?: boolean;
}) {
  const locked = (s: CardSet) => s === 'base' || (gambler && s === 'fly');
  const toggle = (s: CardSet) => {
    if (readOnly || locked(s) || !onChange) return;
    onChange(normalSets(sets.includes(s) ? sets.filter((x) => x !== s) : [...sets, s]));
  };
  const pickShort = (v: boolean) => {
    if (!readOnly && onShort && v !== short) onShort(v);
  };
  const extra = sets.some((s) => s !== 'base');
  const total = cardsIn(sets, { short, gambler });
  const anglers = buildDeck(deckForGame(sets, { short, gambler })).filter((c) => c === 'anglerfish').length;
  return (
    <div className={`sets ${readOnly ? 'ro' : ''}`}>
      <div className="sets-chips" role="group" aria-label="Части">
        {PARTS.map((p) => {
          const on = sets.includes(p.set);
          const fixed = locked(p.set);
          return (
            <button
              key={p.set}
              type="button"
              className={`set-chip ${on ? 'on' : ''} ${fixed ? 'fixed' : ''} set-${p.set}`}
              aria-pressed={on}
              disabled={readOnly || fixed}
              onClick={() => toggle(p.set)}
              title={p.set === 'fly' && gambler ? 'Нужно гэмблеру: в этой части удильщики' : p.note}
            >
              <span className="set-box" aria-hidden>
                {on ? '✓' : ''}
              </span>
              <img src={p.art.startsWith('/') ? p.art : traitArt(p.art as TraitId)} alt="" draggable={false} />
              <span className="set-text">
                <b>{SETS[p.set]}</b>
                <small>
                  {p.cards} карт · {p.set === 'fly' && gambler ? 'нужна гэмблеру' : p.note}
                </small>
              </span>
            </button>
          );
        })}
      </div>
      <div className="sets-len" role="group" aria-label="Длина партии">
        <button type="button" className={!short ? 'on' : ''} aria-pressed={!short} disabled={readOnly} onClick={() => pickShort(false)}>
          <b>Долгая</b>
          <small>вся колода</small>
        </button>
        <button type="button" className={short ? 'on' : ''} aria-pressed={short} disabled={readOnly} onClick={() => pickShort(true)}>
          <b>Быстрая</b>
          <small>половина колоды</small>
        </button>
      </div>
      <button
        type="button"
        className={`set-chip set-gambler ${gambler ? 'on' : ''}`}
        aria-pressed={gambler}
        disabled={readOnly}
        onClick={() => !readOnly && onGambler?.(!gambler)}
        title="Удильщик вскрывается, только если напали на него самого — угадай, кто из пустых зверей с зубами"
      >
        <span className="set-box" aria-hidden>
          {gambler ? '✓' : ''}
        </span>
        <img src={traitArt('anglerfish')} alt="" draggable={false} />
        <span className="set-text">
          <b>Режим гэмблера</b>
          <small>+{GAMBLER_ANGLERS} удильщиков · защищают только себя</small>
        </span>
      </button>
      <p className="sets-hint">
        {short ? `В колоде ${cards(total)} из ${cardsIn(sets, { gambler })}: от каждого вида половина — все свойства на месте.` : `В колоде ${cards(total)}.`}
        {gambler ? ` Удильщиков ${anglers}: нападая на пустое животное, гадаешь — обед это или удильщик.` : ''}
        {sets.includes('continents') ? ' С Континентами у каждого 10 карт в руке.' : ''}
        {sets.includes('plants') ? ` С Растениями кубиков нет: еда лежит на растениях${sets.includes('continents') ? '' : ', в руке 8 карт'}.` : ''}
        {extra && !short ? ' С дополнениями партия длинная — попробуй быструю.' : ''}
        {short && !extra ? ' С одним базовым набором быстрая партия впятером и больше — всего 1–2 хода.' : ''}
      </p>
    </div>
  );
}

/** The active parts as small tags (the table header, the game over window, the lobby for guests). */
export function SetTags({ sets, short = false, gambler = false }: { sets: CardSet[]; short?: boolean; gambler?: boolean }) {
  return (
    <span className="sets-tags">
      {normalSets(sets).map((s) => (
        <span key={s} className={`sets-tag ${s}`}>
          {SETS[s]}
        </span>
      ))}
      {short && <span className="sets-tag short">Быстрая</span>}
      {gambler && <span className="sets-tag gambler">Гэмблер</span>}
    </span>
  );
}
