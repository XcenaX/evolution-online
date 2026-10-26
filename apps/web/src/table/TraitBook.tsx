// «?»: the reference of every trait, laid out like the printed traits sheet: each trait as its card — the header
// in its print colour (EN + RU, «+N»), the picture from the rules and the full text.
import { useEffect } from 'react';
import { motion } from 'motion/react';
import { SETS, TRAITS, type CardSet } from '@evo/engine';
import { TraitCard } from './Cards';

const BASICS = [
  'Животное без свойств ест 1 еду. Каждое свойство с «+1» / «+2» добавляет к этому.',
  'Голодное к фазе вымирания животное погибает. Жир (жёлтые фишки) не считается едой, пока его не потратили.',
  'Очки в конце: 2 за животное, 1 за свойство, плюс «+» свойств.',
];

/** What a section adds in a word (the sets are named as in the box). */
const NOTE: Partial<Record<CardSet, string>> = {
  gift: '18 карт',
  fly: '42 карты: засада, полёт, раковины, Удильщик',
  continents: '42 карты: Лавразия, Гондвана и Океан — у каждой свой корм; животные Океана дают +1 очко',
};

export function TraitBook({ onClose, sets }: { onClose(): void; sets: CardSet[] }) {
  useEffect(() => {
    const key = (e: KeyboardEvent) => e.key === 'Escape' && onClose();
    window.addEventListener('keydown', key);
    return () => window.removeEventListener('keydown', key);
  }, [onClose]);
  const all = Object.values(TRAITS);
  // two cards a row on a phone, a sheet of ~200 px cards on a computer
  const cw = window.innerWidth < 760 ? Math.floor((window.innerWidth - 112) / 2) : 206;
  const groups = (['base', 'gift', 'fly', 'continents'] as CardSet[]).map((s) => ({ set: s, list: all.filter((t) => t.set === s), on: sets.includes(s) }));
  return (
    <motion.div className="modal-veil" initial={{ opacity: 0 }} animate={{ opacity: 1 }} exit={{ opacity: 0 }} onClick={onClose}>
      <motion.div className="book panel-parchment" initial={{ scale: 0.9, y: 20 }} animate={{ scale: 1, y: 0 }} onClick={(e) => e.stopPropagation()} role="dialog" aria-label="Справочник свойств">
        <button className="book-close" onClick={onClose} aria-label="Закрыть">
          ✕
        </button>
        <h2 className="book-title">Справочник свойств</h2>
        <ul className="book-basics">
          {BASICS.map((b) => (
            <li key={b}>{b}</li>
          ))}
        </ul>
        {groups.map((g) => (
          <section key={g.set} className={`book-group ${g.on ? '' : 'off'}`}>
            <h3>
              {SETS[g.set]} {NOTE[g.set] && <small className="book-note">· {NOTE[g.set]}</small>} {!g.on && <small>— не в этой партии</small>}
            </h3>
            <div className="book-grid" style={{ ['--book-cw' as string]: `${cw}px` }}>
              {g.list.map((t) => (
                <TraitCard key={t.id} trait={t.id} w={cw} />
              ))}
            </div>
          </section>
        ))}
      </motion.div>
    </motion.div>
  );
}
